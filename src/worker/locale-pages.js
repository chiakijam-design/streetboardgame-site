// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、言語のページの段（前もって作ったページと、その場で訳すページ）。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
// その場で訳すページは、日本語のページを handleRequest でもう一度組み立ててから訳すので、handleRequest を受け取る。
import { hiddenQuestionIds, stripHiddenQuestions } from '../questions/hidden-public.js';
import { personalizeRoomPage } from '../challenge/share-meta.js';
import { removeLibraryCatalog } from '../challenge/library-catalog.js';
import { injectSearchCopy, removeInfoCopy, setLibraryHeading } from '../content/search-copy.js';
import { localeFromPath, stripLocalePrefix, SEARCH_INDEXED_LOCALES as SEARCH_LOCALE_LIST } from '../i18n/locales.js';
import { localizePublicHtml, localizedAssetRoute } from '../i18n/public-html.js';
import { PUBLIC_LOCALES } from '../generated/public-locales.js';
import { PUBLIC_LOCALE_PAGES } from '../generated/public-locale-pages.js';
import { applyChallengeLibraryMeta, applySeoMeta } from './page-meta.js';
import { INFO_PAGES } from './info-pages.js';
import { renderNotFound } from './not-found.js';

// Only Japanese and English pages are offered for search indexing (see src/i18n/locales.js).
const SEARCH_INDEXED_LOCALES = new Set(SEARCH_LOCALE_LIST);

// 言語のページ（/en/… など。日本語は次の段へ）
export async function localePageResponse(request, env, url, rawPath, path, handleRequest) {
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
      // 2026-12-04（Astra 見直し03）：非公開の一覧が読めない（null）ときも、お題の部分を外して返す
      if (request.method !== 'HEAD' && (hiddenIds === null || hiddenIds?.size)) return new Response(stripHiddenQuestions(await prepared.text(), hiddenIds), { status: 200, headers });
      return new Response(request.method === 'HEAD' ? null : prepared.body, { status: 200, headers });
    }
  }
  if (locale !== 'ja') {
    // 2026-12-05（本人 OK）：ない言語・訳が読めないときも、文字だけの Not Found でなく日本語の案内ページ（404）
    if (!PUBLIC_LOCALES.includes(locale)) return renderNotFound(request, env);
    const assetRoute = localizedAssetRoute(rawPath);
    if (!assetRoute) return renderNotFound(request, env, locale);
    const dictionary = await env.ASSETS.fetch(new Request(new URL(`/locale-assets/${locale}.json`, url.origin), { method: 'GET' }));
    if (!dictionary.ok) return renderNotFound(request, env);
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
      // 2026-12-22（見直し ③20）：日本語の検索用の題と説明（SEARCH_META）は訳のデータにないので、訳のある元の文に戻してから訳す
      const infoPage = INFO_PAGES[stripLocalePrefix(rawPath).replace(/\/+$/, '')];
      if (infoPage) baseHtml = applySeoMeta(baseHtml, infoPage);
      // 2026-12-18：日本語のページに足した書き下ろしの説明は、訳す前に外す（4言語にはその言語の文をあとで入れる）
      baseHtml = removeInfoCopy(baseHtml);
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
}
