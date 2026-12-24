// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、10問パックのページと英・西・葡の読みものの段。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { hiddenQuestionIds, stripHiddenQuestions, trimPackQuestions } from '../questions/hidden-public.js';
import { matchPackPage, renderPackPage, SEARCH_COPY_LOCALES, matchIntlGuide, intlGuidePath, renderIntlGuide, seasonalQuestions } from '../content/search-copy.js';
import { PUBLIC_LOCALES } from '../generated/public-locales.js';
import { keepAnalyticsExclusion } from './redirects.js';
import { renderNotFound } from './not-found.js';
import { questionPackBySlug } from '../challenge/packs.js';
import { PACK_QUESTIONS } from '../generated/pack-questions.js';
import { readQuestionCatalogRowsForPlays } from '../db/question-catalog.js';

// 2026-12-05（F1 Codex 09）：パックの紹介の10問を、作成の画面（questionPackCards）と同じ並び・同じ本文にする。
// 前は組み立てたときの同梱のお題だけから選んでいたので、運営が足して採用したお題（HLD…）が紹介に出ず、
// 「わたしのトリセツ10問」などで紹介と作成の1問目から違っていた。日本語・英語は、公開中のお題を D1 から読んで
// パックの番号の順に並べる（採用中は D1 の本文、D1 にない同梱のお題は同梱の本文）。読めないときは同梱だけ
// （非公開の一覧が読めないときは、このあと stripHiddenQuestions がお題の行を全部外す）。
export async function packPageQuestions(env, slug, locale) {
  if (!['ja', 'en'].includes(locale)) return null;
  const pack = questionPackBySlug(slug, locale === 'en');
  const bundled = new Map((PACK_QUESTIONS[slug]?.[locale] || (locale === 'ja' ? seasonalQuestions(slug) : [])).map((question) => [String(question.id), question]));
  if (!pack || typeof env?.REMOTE_DB?.prepare !== 'function') return null;
  let rows;
  try {
    rows = (await readQuestionCatalogRowsForPlays(env.REMOTE_DB, pack.questionIds))?.results || [];
  } catch {
    return null;
  }
  const catalog = new Map(rows.map((row) => [String(row.question_id), row]));
  return pack.questionIds.flatMap((id) => {
    const row = catalog.get(String(id));
    if (!row) return bundled.has(String(id)) ? [bundled.get(String(id))] : [];
    if (row.status !== 'approved') return [];
    try {
      const choices = JSON.parse(row.catalog_choices);
      return Array.isArray(choices) && choices.length >= 5 && row.catalog_title ? [{ id: String(id), title: row.catalog_title, choices: choices.slice(0, 5) }] : [];
    } catch {
      return [];
    }
  });
}

// 10問パックのページ（検索の言語ごと）
export async function packPageResponse(request, env, url, rawPath, path) {
  // One page per 10-question pack (2026-11-16), written separately for each
  // search language. Other public languages go to their library page.
  const packPage = matchPackPage(path);
  if (packPage) {
    if (!SEARCH_COPY_LOCALES.includes(packPage.locale)) {
      // 2026-12-05（本人「ちっちゃいこと4つとも直す」）：ない言語のパックの住所も、ほかの 404 と同じ案内ページ（文字だけの Not Found にしない）
      if (!PUBLIC_LOCALES.includes(packPage.locale)) return renderNotFound(request, env);
      // 2026-12-05（F1 Codex 07）：「アクセス解析を停止」の指定は引き継ぐ
      return Response.redirect(keepAnalyticsExclusion(new URL('/' + packPage.locale + '/challenge/library', url.origin), url).toString(), 301);
    }
    if (rawPath !== path) return Response.redirect(url.origin + path + url.search, 301);
    // 2026-11-22（Gemini 見直し9）：/ja/ 付きは日本語の正しい住所へ（同じページを2つの住所で出さない）
    if (/^\/ja\//.test(path)) return Response.redirect(url.origin + path.slice(3) + url.search, 301);
    const questions = request.method === 'HEAD' ? null : await packPageQuestions(env, packPage.slug, packPage.locale);
    return new Response(request.method === 'HEAD' ? null : trimPackQuestions(stripHiddenQuestions(renderPackPage(packPage.slug, packPage.locale, questions), await hiddenQuestionIds(env))), {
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
