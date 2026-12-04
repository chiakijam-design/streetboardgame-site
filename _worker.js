import { isRetiredLivePage, liveRetiredResponse, isRemovedPricingPage, isRemovedRefundPage, removedPricingResponse } from './src/retired/live.js';
import { handleAdminApi } from './src/admin/api.js';
import { handleChallengeApi } from './src/challenge/api.js';
import { handleQuestionApi } from './src/questions/api.js';
import { handleContactApi } from './src/contact/api.js';
import { infoPageMarkup, infoPageFontStyles } from './src/generated/info-pages.js';
import { injectLibraryCatalog, removeLibraryCatalog } from './src/challenge/library-catalog.js';
import { hiddenQuestionIds, stripHiddenQuestions, trimPackQuestions } from './src/questions/hidden-public.js';
import { personalizeRoomPage } from './src/challenge/share-meta.js';
import { injectChallengeCopy, injectHomeCopy, injectSearchCopy, matchPackPage, setLibraryHeading, renderPackPage, SEARCH_COPY_LOCALES, matchIntlGuide, intlGuidePath, renderIntlGuide } from './src/content/search-copy.js';
import { localeFromPath, stripLocalePrefix, SEARCH_INDEXED_LOCALES as SEARCH_LOCALE_LIST } from './src/i18n/locales.js';
import { localizePublicHtml, localizedAssetRoute } from './src/i18n/public-html.js';
import { PUBLIC_LOCALES } from './src/generated/public-locales.js';
import { PUBLIC_LOCALE_PAGES } from './src/generated/public-locale-pages.js';
import { pvRegionMode } from './src/analytics/pv-regions.js';
import { pvPublicPath } from './src/analytics/pv-policy.js';
import { applySeoMeta, applyChallengeLibraryMeta, selectQuestionDataScript, applyChallengeShareMeta } from './src/worker/page-meta.js';
import { INFO_PAGES } from './src/worker/info-pages.js';
import { withSecurityHeaders } from './src/worker/security-headers.js';
import { handleScheduled } from './src/worker/scheduled.js';
// LIVE ended (2026-10-23) and its code was removed (2026-11-15). The Durable
// Object classes stay as empty stubs so no deployment migration is needed.
export { LiveRoomCoordinator, LiveVoteShard } from './src/retired/durable-objects.js';

// Cloudflare Workers 静的サイト + ルーティング
// https://developers.cloudflare.com/pages/functions/advanced-mode/
//
// 現行の通常版、共通ページ、法務ページと静的アセットだけを配信する（LIVE版は2026-11-15に削除）。
// 廃止したゲームURLとAPIは互換転送せず404を返す。

// Only Japanese and English pages are offered for search indexing (see src/i18n/locales.js).
const SEARCH_INDEXED_LOCALES = new Set(SEARCH_LOCALE_LIST);
// 2026-11-27 (Codex review 11/26 #2-12): translation scripts are named by a hash of their content (tools/build-public-locale-pages.mjs), so they are cached for a year too.
const HASHED_BUILD_ASSET_PATH = /^\/(?:dist\/(?:[a-z0-9_]+-[a-z0-9]{8}\.js|[a-z0-9-]+-[a-f0-9]{12}\.css)|assets\/vendor\/react(?:-dom)?\.production\.min-[a-f0-9]{12}\.js|locale-assets\/[a-z]{2}(?:-[A-Za-z]{4})?-[a-f0-9]{12}\.js)$/i;
const VERSIONED_STATIC_ASSET_PATH = /\.(?:css|js|png|jpe?g|svg|webp|woff2)$/i;
const RETIRED_GAME_PATHS = new Set([
  '/love',
  '/friends',
  '/family',
  '/boardgame',
  '/remote',
  '/remote-boardgame',
  '/live',
  '/live-guide',
]);
const CHALLENGE_PAGE_PATHS = new Set([
  '/challenge',
  '/challenge/manage',
  '/challenge/ranking',
  '/challenge/library',
]);
const LIVE_CHALLENGE_PATH = '/live-challenge';
const LEGAL_PAGE_FILES = Object.freeze({
  '/terms': '/terms.html',
  '/privacy': '/privacy.html',
  '/legal': '/legal.html',
  '/refund-policy': '/refund-policy.html',
  '/content-guidelines': '/content-guidelines.html',
  '/minor-policy': '/minor-policy.html',
});

export default {
  async fetch(request, env) {
    const pvMode = pvRegionMode(request.cf); // Capture trusted metadata before Request cloning.
    const googleRegion = request.cf?.country === 'JP' ? { country: 'JP' } : null;
    // These HTML documents are rewritten with a fresh nonce and choice UI.
    // A template's validator cannot validate the rewritten representation.
    if (/^(?:GET|HEAD)$/.test(request.method) && pvPublicPath(new URL(request.url).pathname, PUBLIC_LOCALES)) {
      const headers = new Headers(request.headers);
      headers.delete('if-none-match');
      headers.delete('if-modified-since');
      request = new Request(request, { headers });
    }
    return withSecurityHeaders(await handleRequest(request, env), request, env, pvMode, googleRegion);
  },
  async scheduled(controller, env, context) {
    handleScheduled(controller, env, context);
  },
};

async function handleRequest(request, env) {
    const url = new URL(request.url);

    const isPublicHostname = url.hostname === 'streetboardgame.com'
      || url.hostname === 'www.streetboardgame.com';
    if (isPublicHostname && (url.protocol !== 'https:' || url.hostname !== 'www.streetboardgame.com')) {
      url.hostname = 'www.streetboardgame.com';
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    let rawPath;
    try {
      rawPath = decodeURIComponent(url.pathname);
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
      // Invalid percent escapes / UTF-8 are client errors, not Worker failures.
      // Do not reflect the request path or exception details in the response.
      return new Response(request.method === 'HEAD' ? null : 'Bad Request', {
        status: 400,
        headers: {
          'content-type': 'text/plain; charset=UTF-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow, noarchive',
        },
      });
    }
    const path = rawPath.replace(/\/+$/, '');
    if (isRemovedPricingPage(path) || isRemovedRefundPage(path)) return removedPricingResponse(request);
    if (isRetiredLivePage(path, url.searchParams)) return liveRetiredResponse(request);
    if (path.startsWith('/api/live')) return liveRetiredResponse(request, true);
    // These build artifacts are fetched internally; stable locale URLs are
    // the public entry points, including historical invitation query strings.
    if (path.startsWith('/locale-pages/')) return new Response('Not Found', { status: 404 });

    // One page per 10-question pack (2026-11-16), written separately for each
    // search language. Other public languages go to their library page.
    const packPage = matchPackPage(path);
    if (packPage) {
      if (!SEARCH_COPY_LOCALES.includes(packPage.locale)) {
        if (!PUBLIC_LOCALES.includes(packPage.locale)) return new Response('Not Found', { status: 404, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
        return Response.redirect(url.origin + '/' + packPage.locale + '/challenge/library', 301);
      }
      if (rawPath !== path) return Response.redirect(url.origin + path + url.search, 301);
      // 2026-11-22（Gemini 見直し9）：/ja/ 付きは日本語の正しい住所へ（同じページを2つの住所で出さない）
      if (/^\/ja\//.test(path)) return Response.redirect(url.origin + path.slice(3) + url.search, 301);
      return new Response(request.method === 'HEAD' ? null : trimPackQuestions(stripHiddenQuestions(renderPackPage(packPage.slug, packPage.locale), await hiddenQuestionIds(env))), {
        status: 200,
        headers: { 'content-type': 'text/html; charset=UTF-8', 'cache-control': 'public, max-age=0, must-revalidate' },
      });
    }

    // 2026-11-27 (Codex review 11/26 #2-1): reading pages for the English, Spanish and Portuguese searches.
    const intlGuide = matchIntlGuide(rawPath);
    if (intlGuide) {
      const canonicalPath = intlGuidePath(intlGuide.locale, intlGuide.key);
      if (rawPath !== canonicalPath) return Response.redirect(url.origin + canonicalPath + url.search, 301);
      // 2026-12-03 (Astra #1-2): the example questions in the English, Spanish and Portuguese articles also follow the hidden-question list
      return new Response(request.method === 'HEAD' ? null : stripHiddenQuestions(renderIntlGuide(intlGuide.locale, intlGuide.key), await hiddenQuestionIds(env)), {
        status: 200,
        headers: { 'content-type': 'text/html; charset=UTF-8', 'cache-control': 'public, max-age=0, must-revalidate' },
      });
    }

    if (path.startsWith('/legal-history/')) {
      const response = await env.ASSETS.fetch(new Request(url, { method: 'GET' }));
      const headers = new Headers(response.headers);
      headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
      headers.set('cache-control', 'no-store');
      let body = response.body;
      if (response.ok && /text\/html/i.test(headers.get('content-type') || '')) {
        const notice = '<aside style="max-width:68rem;margin:1rem auto;padding:1rem;background:#fff5d0;border:2px solid #333;line-height:1.8;font-family:sans-serif"><strong>改定前の版</strong><p>これは改定前の版です。現在の内容は各ページをご覧ください。</p><a href="/challenge">無料クイズ</a> / <a href="/contact">お問い合わせフォーム</a></aside>';
        // 2026-11-17: /creator-terms and /refund-policy are gone (410). Links to
        // them inside an archived version point to the archived copy of the same
        // period instead (the archive files themselves stay byte-identical).
        const era = /^\/legal-history\/2026-10-23-/.test(path) ? '2026-10-23-' : '';
        body = (await response.text())
          .replace(/(href="|"url":")((?:https:\/\/www\.streetboardgame\.com)?)\/(creator-terms|refund-policy)"/g, (match, attr, origin, page) => `${attr}${origin}/legal-history/${era}${page}.html"`)
          .replace(/<body\b[^>]*>/i, '$&' + notice)
          // 2026-11-27（Codex 見直し 11/26 ①-10）：ページの中の robots の印も HTTP の印とそろえる（保存している原本は変えない）
          .replace(/(<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=)["'][^"']*["']/i, '$1"noindex, nofollow, noarchive"');
      }
      return new Response(request.method === 'HEAD' ? null : body, { status: response.status, headers });
    }

    // Cloudflare Access only protects the custom domain. Do not expose the
    // management surface through the Worker preview hostname, which would
    // otherwise bypass the Access policy applied to www.streetboardgame.com.
    const isWorkersDevHost = url.hostname.endsWith('.workers.dev');
    const isAdminSurface = /^\/question-ops(?:\/|$)/.test(path)
      || /^\/api\/(?:admin|questions\/admin)(?:\/|$)/.test(path);
    if (isWorkersDevHost && isAdminSurface) {
      return new Response(request.method === 'HEAD' ? null : 'Not Found', {
        status: 404,
        headers: {
          'content-type': 'text/plain; charset=UTF-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow, noarchive',
        },
      });
    }

    const cleanHtmlPaths = {
      '/index.html': '/',
      '/en/index.html': '/en/',
      '/en/terms.html': '/en/terms',
      '/en/privacy.html': '/en/privacy',
      '/challenge.html': '/challenge',
      '/live_challenge.html': LIVE_CHALLENGE_PATH,
      '/question_ops.html': '/question-ops',
    };
    // /en (no slash) used to render the full runtime catalog inline (~640KB).
    // The English top page lives at /en/ like every other locale (2026-11-15).
    if (rawPath === '/en') {
      return Response.redirect(url.origin + '/en/' + url.search, 301);
    }
    // 2026-11-22（Gemini 見直し9）：ほかの言語のトップも /es → /es/ にそろえる
    const bareLocale = /^\/([a-z]{2}(?:-[A-Za-z]{2,4})?)$/.exec(rawPath);
    if (bareLocale && bareLocale[1] !== 'ja' && PUBLIC_LOCALES.includes(bareLocale[1])) {
      return Response.redirect(url.origin + rawPath + '/' + url.search, 301);
    }
    if (cleanHtmlPaths[rawPath]) {
      return Response.redirect(url.origin + cleanHtmlPaths[rawPath] + url.search, 301);
    }

    // Operator sign-in lives under /api/questions/admin/ so the Cloudflare Access
    // policy that guards /question-ops and its APIs also guards it (2026-11-15).
    if (path === '/api/questions/admin/session' || path.startsWith('/api/questions/admin/session/') || path === '/api/security/csp-report') {
      return handleAdminApi(request, env, path);
    }

    if (path.startsWith('/api/remote')) {
      return new Response(JSON.stringify({ error: 'not-found' }), {
        status: 404,
        headers: {
          'content-type': 'application/json; charset=UTF-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow, noarchive',
        },
      });
    }

    if (path.startsWith('/api/challenge')) {
      return handleChallengeApi(request, env, path);
    }

    if (path === '/api/contact') {
      return handleContactApi(request, env);
    }

    if (path.startsWith('/api/questions')) {
      return handleQuestionApi(request, env, path);
    }

    const locale = localeFromPath(rawPath);
    const preparedPath = rawPath !== '/en' && PUBLIC_LOCALE_PAGES[path];
    // 2026-11-22（Gemini 見直し9）：言語のページの下の階層は、末尾の / なしが正しい住所（/en/challenge/ → /en/challenge）
    if (preparedPath && rawPath !== path && path.split('/').filter(Boolean).length > 1) {
      return Response.redirect(url.origin + path + url.search, 301);
    }
    if (preparedPath) {
      const prepared = await env.ASSETS.fetch(new Request(new URL(preparedPath, url.origin), { method: 'GET' }));
      if (prepared.ok) {
        const headers = new Headers(prepared.headers);
        headers.set('content-type', 'text/html; charset=UTF-8');
        headers.set('cache-control', 'public, max-age=0, must-revalidate');
        headers.delete('etag');
        if (url.searchParams.has('room') || /\/(?:manage|ranking)$/.test(path)) {
          headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
          if (locale !== 'en') headers.set('cache-control', 'no-store');
        } else if (!SEARCH_INDEXED_LOCALES.has(locale)) {
          headers.set('x-robots-tag', 'noindex, follow');
        }
        // 2026-11-22（Gemini 見直し1）：前もって作った多言語ページにも、非公開にしたお題を残さない
        const hiddenIds = request.method === 'HEAD' ? null : await hiddenQuestionIds(env);
        if (request.method !== 'HEAD' && url.searchParams.has('room') && stripLocalePrefix(path) === '/challenge') {
          const shared = await personalizeRoomPage(stripHiddenQuestions(await prepared.text(), hiddenIds), env, url, locale);
          if (shared.personalized) headers.set('cache-control', 'no-store');
          return new Response(shared.html, { status: 200, headers });
        }
        if (hiddenIds && hiddenIds.size) return new Response(stripHiddenQuestions(await prepared.text(), hiddenIds), { status: 200, headers });
        return new Response(request.method === 'HEAD' ? null : prepared.body, { status: 200, headers });
      }
    }
    if (locale !== 'ja') {
      if (!PUBLIC_LOCALES.includes(locale)) return new Response('Not Found', { status: 404, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
      const assetRoute = localizedAssetRoute(rawPath);
      if (!assetRoute) return renderNotFound(request, env, locale);
      const dictionary = await env.ASSETS.fetch(new Request(new URL(`/locale-assets/${locale}.json`, url.origin), { method: 'GET' }));
      if (!dictionary.ok) return new Response('Not Found', { status: 404, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
      let data;
      try { data = await dictionary.json(); }
      catch { return new Response('Translation unavailable', { status: 503, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } }); }
      const baseUrl = new URL(assetRoute, url.origin);
      // Reuse the existing public information-page renderer and game templates.
      const baseRequest = new Request(baseUrl, { method: 'GET', headers: request.headers });
      // Static .html aliases redirect to Japanese routes in handleRequest.
      // Fetch the template directly so localized URLs do not lose their locale.
      const response = assetRoute.endsWith('.html')
        ? await env.ASSETS.fetch(baseRequest)
        : await handleRequest(baseRequest, env);
      if (response.status === 404) return renderNotFound(request, env, locale);
      if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || '')) return response;
      const headers = new Headers(response.headers);
      headers.delete('etag');
      headers.delete('content-length');
      headers.delete('content-encoding');
      if (url.searchParams.has('room') || /\/(?:manage|ranking)$/.test(path)) {
        headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
        headers.set('cache-control', 'no-store');
      } else if (!SEARCH_INDEXED_LOCALES.has(locale)) {
        headers.set('x-robots-tag', 'noindex, follow');
      }
      let rendered;
      try {
        let baseHtml = await response.text();
        // 2026-11-27（Codex 見直し 11/26 ①-6）：読みもののない言語でも、一覧の最初の見出しをクイズ作成の文ではなく「10問パック」の訳にする
        if (stripLocalePrefix(rawPath).replace(/\/+$/, '') === '/challenge/library') baseHtml = setLibraryHeading(removeLibraryCatalog(applyChallengeLibraryMeta(baseHtml)), 'ja');
        rendered = localizePublicHtml(baseHtml, data, url, PUBLIC_LOCALES);
        // Original copy for the search languages goes in after translation.
        rendered = injectSearchCopy(rendered, locale, stripLocalePrefix(rawPath).replace(/\/+$/, '') || '/');
        rendered = stripHiddenQuestions(rendered, await hiddenQuestionIds(env));
        if (url.searchParams.has('room') && stripLocalePrefix(rawPath).replace(/\/+$/, '') === '/challenge') {
          rendered = (await personalizeRoomPage(rendered, env, url, locale)).html;
        }
      }
      catch { return new Response('Translation unavailable', { status: 503, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } }); }
      return new Response(request.method === 'HEAD' ? null : rendered, { status: response.status, headers });
    }

    if (rawPath !== '/' && rawPath.endsWith('/') && CHALLENGE_PAGE_PATHS.has(path)) {
      return Response.redirect(url.origin + path + url.search, 301);
    }

    if (CHALLENGE_PAGE_PATHS.has(path)) {
      const challengeUrl = new URL('/challenge.html', url.origin);
      const response = await env.ASSETS.fetch(new Request(challengeUrl.toString(), {
        method: 'GET',
        headers: request.headers,
      }));
      const headers = new Headers(response.headers);
      headers.set('content-type', 'text/html; charset=UTF-8');
      if (url.searchParams.has('room') || path === '/challenge/manage' || path === '/challenge/ranking') {
        headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
      }
      const html = request.method === 'HEAD' ? null : await response.text();
      const localizedBody = html && path === '/challenge/library'
        ? setLibraryHeading(injectLibraryCatalog(applyChallengeLibraryMeta(html)), 'ja')
        : html && path === '/challenge'
          ? injectChallengeCopy(applyChallengeShareMeta(html, url), 'ja')
          : html;
      let body = localizedBody ? selectQuestionDataScript(stripHiddenQuestions(localizedBody, await hiddenQuestionIds(env)), 'ja') : localizedBody;
      // 2026-11-22（Gemini 見直し27）：管理・ボードの画面は、ページの中の印も noindex に（HTTP の印と同じ）
      if (body && (path === '/challenge/manage' || path === '/challenge/ranking')) body = body.replace(/(<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=)["'][^"']*["']/i, '$1"noindex, nofollow, noarchive"');
      if (body && path === '/challenge' && url.searchParams.has('room')) {
        const shared = await personalizeRoomPage(body, env, url, 'ja');
        body = shared.html;
        if (shared.personalized) headers.set('cache-control', 'no-store');
      }
      return new Response(body, {
        status: response.status,
        headers,
      });
    }

    if (RETIRED_GAME_PATHS.has(path)) {
      return renderNotFound(request, env);
    }

    if (rawPath !== '/' && rawPath.endsWith('/') && path === '/question-ops') {
      return Response.redirect(url.origin + path, 301);
    }

    if (path === '/question-ops') {
      const opsUrl = new URL('/question_ops.html', url.origin);
      const response = await env.ASSETS.fetch(new Request(opsUrl.toString(), {
        method: 'GET',
        headers: request.headers,
      }));
      const headers = new Headers(response.headers);
      headers.set('content-type', 'text/html; charset=UTF-8');
      headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
      headers.set('cache-control', 'no-store');
      headers.set('referrer-policy', 'no-referrer');
      return new Response(request.method === 'HEAD' ? null : await response.text(), { status: response.status, headers });
    }

    const cleanLegalPath = Object.entries(LEGAL_PAGE_FILES)
      .find(([, file]) => rawPath === file)?.[0];
    if (cleanLegalPath) {
      return Response.redirect(url.origin + cleanLegalPath, 301);
    }

    if (rawPath !== '/' && rawPath.endsWith('/') && LEGAL_PAGE_FILES[path]) {
      return Response.redirect(url.origin + path, 301);
    }

    if (LEGAL_PAGE_FILES[path]) {
      const legalUrl = new URL(LEGAL_PAGE_FILES[path], url.origin);
      const response = await env.ASSETS.fetch(new Request(legalUrl.toString(), {
        method: 'GET',
        headers: request.headers,
      }));
      const headers = new Headers(response.headers);
      headers.set('content-type', 'text/html; charset=UTF-8');
      return new Response(request.method === 'HEAD' ? null : await response.text(), {
        status: response.status,
        headers,
      });
    }

    const pageMap = INFO_PAGES;

    if (rawPath !== '/' && rawPath.endsWith('/') && pageMap[path]) {
      return Response.redirect(url.origin + path, 301);
    }

    if (pageMap[path]) {
      const indexUrl = new URL('/index.html', url.origin);
      const indexRequest = new Request(indexUrl.toString(), {
        method: 'GET',
        headers: request.headers,
      });
      const response = await env.ASSETS.fetch(indexRequest);
      const html = await response.text();
      const headers = new Headers(response.headers);
      headers.set('content-type', 'text/html; charset=UTF-8');
      let rendered = html.replace(
        /<div id="root"[^>]*>[\s\S]*?<\/div><!-- \/home-prerender -->/,
        () => `<div id="root" aria-live="polite">${infoPageMarkup[path]}</div><!-- /home-prerender -->`,
      );
      if (infoPageFontStyles[path]) {
        rendered = rendered
          .replace(/<link id="brand-font-styles" data-href="[^"]+"/, `<link id="brand-font-styles" data-page-subset="true" data-href="${infoPageFontStyles[path]}"`)
          .replace(/(<noscript id="brand-font-fallback"><link href=")[^"]+/, `$1${infoPageFontStyles[path]}`);
      }
      return new Response(applySeoMeta(rendered, pageMap[path]), {
        status: 200,
        headers,
      });
    }

    // 旧Wix URL → 正規URLへ恒久リダイレクト
    const redirectMap = {
      '/watachan': '/',
      '/contact': '/about?to=contact',
    };

    if (redirectMap[path]) {
      const target = new URL(redirectMap[path], url.origin);
      return Response.redirect(target.toString(), 301);
    }

    // 静的アセットをそのまま返す (env.ASSETS は wrangler.jsonc の assets binding)
    const response = await env.ASSETS.fetch(request);

    // トップ（日本語）：最初の画面の下、フッターの上に読みものを入れる（2026-11-16）
    if (path === '' && response.ok && /text\/html/i.test(response.headers.get('content-type') || '')) {
      const headers = new Headers(response.headers);
      headers.delete('etag');
      headers.delete('content-length');
      return new Response(request.method === 'HEAD' ? null : stripHiddenQuestions(injectHomeCopy(await response.text(), 'ja'), await hiddenQuestionIds(env)), { status: 200, headers });
    }

    // 存在しないURLは、検索エンジンにも正しく伝わる404ページを返す
    if (response.status === 404) {
      return renderNotFound(request, env);
    }

    if (response.ok && (path === '/llms.txt' || /^\/assets\/locale-share-v2\/[a-z-]+\.jpg$/i.test(path))) {
      const headers = new Headers(response.headers);
      if (path === '/llms.txt') headers.set('content-type', 'text/plain; charset=UTF-8');
      else headers.set('cache-control', 'public, max-age=86400, stale-while-revalidate=604800');
      return new Response(response.body, { status: response.status, headers });
    }

    if (response.ok && (HASHED_BUILD_ASSET_PATH.test(url.pathname) || isVersionedStaticAsset(url))) {
      const headers = new Headers(response.headers);
      headers.set('cache-control', 'public, max-age=31536000, immutable');
      return new Response(response.body, { status: response.status, headers });
    }

    return response;
}

async function renderNotFound(request, env, locale = 'ja') {
  const origin = new URL(request.url).origin;
  const headers = {
    'content-type': 'text/html; charset=UTF-8',
    'cache-control': 'no-cache, must-revalidate',
    'x-robots-tag': 'noindex, follow',
  };
  if (request.method === 'HEAD') return new Response(null, { status: 404, headers });
  const template = await env.ASSETS.fetch(new Request(new URL('/404.html', origin)));
  let html = await template.text();
  if (!template.ok) headers['content-type'] = 'text/plain; charset=UTF-8';
  else if (locale !== 'ja') {
    try {
      const dictionary = await env.ASSETS.fetch(new Request(new URL(`/locale-assets/${locale}.json`, origin)));
      if (dictionary.ok) html = localizePublicHtml(html, await dictionary.json(), new URL(`/${locale}/`, origin), [], { errorPage: true });
    } catch { /* 訳が読めなくても案内ページを返す。 */ }
  }
  return new Response(html, { status: 404, headers });
}

function isVersionedStaticAsset(url) {
  const version = String(url.searchParams.get('v') || '');
  return VERSIONED_STATIC_ASSET_PATH.test(url.pathname)
    && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(version);
}

function jsonResponse(data, status = 200, extraHeaders) {
  const headers = new Headers(extraHeaders || {});
  headers.set('content-type', 'application/json; charset=UTF-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}
