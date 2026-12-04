import { injectLibraryCatalog, removeLibraryCatalog } from './src/challenge/library-catalog.js';
import { hiddenQuestionIds, stripHiddenQuestions } from './src/questions/hidden-public.js';
import { personalizeRoomPage } from './src/challenge/share-meta.js';
import { injectChallengeCopy, injectHomeCopy, injectSearchCopy, setLibraryHeading } from './src/content/search-copy.js';
import { localeFromPath, stripLocalePrefix, SEARCH_INDEXED_LOCALES as SEARCH_LOCALE_LIST } from './src/i18n/locales.js';
import { localizePublicHtml, localizedAssetRoute } from './src/i18n/public-html.js';
import { PUBLIC_LOCALES } from './src/generated/public-locales.js';
import { PUBLIC_LOCALE_PAGES } from './src/generated/public-locale-pages.js';
import { pvRegionMode } from './src/analytics/pv-regions.js';
import { pvPublicPath } from './src/analytics/pv-policy.js';
import { applyChallengeLibraryMeta, selectQuestionDataScript, applyChallengeShareMeta } from './src/worker/page-meta.js';
import { renderNotFound } from './src/worker/not-found.js';
import { staticAssetResponse } from './src/worker/static-assets.js';
import { withSecurityHeaders } from './src/worker/security-headers.js';
import { handleScheduled } from './src/worker/scheduled.js';
import { retiredPageResponse, htmlAliasRedirect, retiredGameResponse, legacyRedirect } from './src/worker/redirects.js';
import { workersDevAdminResponse, apiResponse } from './src/worker/api-routes.js';
import { packPageResponse, intlGuideResponse } from './src/worker/content-pages.js';
import { legalHistoryResponse, legalPageResponse } from './src/worker/legal-pages.js';
import { opsPageResponse } from './src/worker/ops-page.js';
import { infoPageResponse } from './src/worker/info-page-route.js';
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
const CHALLENGE_PAGE_PATHS = new Set([
  '/challenge',
  '/challenge/manage',
  '/challenge/ranking',
  '/challenge/library',
]);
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
    { const routed = await retiredPageResponse(request, url, path); if (routed) return routed; }

    { const routed = await packPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await intlGuideResponse(request, env, url, rawPath); if (routed) return routed; }

    { const routed = await legalHistoryResponse(request, env, url, path); if (routed) return routed; }

    { const routed = await workersDevAdminResponse(request, url, path); if (routed) return routed; }

    { const routed = await htmlAliasRedirect(url, rawPath); if (routed) return routed; }

    { const routed = await apiResponse(request, env, path); if (routed) return routed; }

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

    { const routed = await retiredGameResponse(request, env, path); if (routed) return routed; }

    { const routed = await opsPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await legalPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await infoPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await legacyRedirect(url, path); if (routed) return routed; }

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

    return staticAssetResponse(response, url, path);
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
