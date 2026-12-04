// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、10問パックのページと英・西・葡の読みものの段。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { hiddenQuestionIds, stripHiddenQuestions, trimPackQuestions } from '../questions/hidden-public.js';
import { matchPackPage, renderPackPage, SEARCH_COPY_LOCALES, matchIntlGuide, intlGuidePath, renderIntlGuide } from '../content/search-copy.js';
import { PUBLIC_LOCALES } from '../generated/public-locales.js';
import { keepAnalyticsExclusion } from './redirects.js';

// 10問パックのページ（検索の言語ごと）
export async function packPageResponse(request, env, url, rawPath, path) {
  // One page per 10-question pack (2026-11-16), written separately for each
  // search language. Other public languages go to their library page.
  const packPage = matchPackPage(path);
  if (packPage) {
    if (!SEARCH_COPY_LOCALES.includes(packPage.locale)) {
      if (!PUBLIC_LOCALES.includes(packPage.locale)) return new Response('Not Found', { status: 404, headers: { 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
      // 2026-12-05（F1 Codex 07）：「アクセス解析を停止」の指定は引き継ぐ
      return Response.redirect(keepAnalyticsExclusion(new URL('/' + packPage.locale + '/challenge/library', url.origin), url).toString(), 301);
    }
    if (rawPath !== path) return Response.redirect(url.origin + path + url.search, 301);
    // 2026-11-22（Gemini 見直し9）：/ja/ 付きは日本語の正しい住所へ（同じページを2つの住所で出さない）
    if (/^\/ja\//.test(path)) return Response.redirect(url.origin + path.slice(3) + url.search, 301);
    return new Response(request.method === 'HEAD' ? null : trimPackQuestions(stripHiddenQuestions(renderPackPage(packPage.slug, packPage.locale), await hiddenQuestionIds(env))), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=UTF-8', 'cache-control': 'public, max-age=0, must-revalidate' },
    });
  }
}

// 英・西・葡の読みもの
export async function intlGuideResponse(request, env, url, rawPath) {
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
}
