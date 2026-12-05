// 2026-12-05（F1 の見直し）：パックの紹介と作成の10問をそろえる直しと、集客の直しを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../../_worker.js';
import { diskAssets, migratedD1 } from '../helpers/golden.mjs';
import { resetHiddenQuestionCache } from '../../src/questions/hidden-public.js';
import { questionPackCards } from '../../src/challenge/packs.js';
import { applyManagedQuestionCards } from '../../src/questions/catalog.js';
import { renderChallengeCopy } from '../../src/content/search-copy.js';

const ORIGIN = 'https://www.streetboardgame.com';
const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const qids = (html) => [...html.matchAll(/<li data-qid="([^"]+)"/g)].map((match) => match[1]);

test('Codex 09: 運営が足して採用したお題も、紹介のページに作成の画面と同じ順で出る', async () => {
  const { sqlite, db } = migratedD1();
  sqlite.prepare("UPDATE question_catalog SET status = 'approved' WHERE question_id IN ('HLD101', 'HLD292')").run();
  resetHiddenQuestionCache();
  const env = { REMOTE_DB: db, ASSETS: diskAssets() };
  const html = await (await worker.fetch(new Request(`${ORIGIN}/challenge/library/my-manual`), env)).text();
  const shown = qids(html);
  assert.equal(shown.length, 10);
  assert.deepEqual(shown.slice(0, 2), ['HLD101', 'HLD292']);
  // 作成の画面の並び（questionPackCards）と同じ
  const rows = sqlite.prepare("SELECT question_id AS id, title, choices_json, source_kind AS sourceKind, status FROM question_catalog WHERE status = 'approved'").all()
    .map((row) => ({ ...row, choices: JSON.parse(row.choices_json) }));
  const { loadBuiltInJapaneseCards } = await import('../../tools/build-library-catalog.mjs');
  const base = await loadBuiltInJapaneseCards(new URL('../../', import.meta.url));
  const hidden = sqlite.prepare("SELECT question_id FROM question_catalog WHERE status <> 'approved'").all().map((row) => row.question_id);
  const allCards = applyManagedQuestionCards(base, rows, 'challenge', 'ja', hidden);
  assert.deepEqual(questionPackCards(allCards, 'my-manual', false, 10).map((card) => String(card.id)), shown);
  resetHiddenQuestionCache();
});

test('Gemini 4・Codex 18: 英語の読みもの3本も日本の計測の対象。英語の記事から来た参照元の道も残す。結果からの移動を数える', () => {
  const analytics = read('analytics.js');
  for (const slug of ['how-well-do-you-know-me-questions', 'quiz-ideas-for-friends-couples-coworkers', 'after-the-reveal-conversation-ideas']) {
    assert.ok(analytics.includes(`'/guide/${slug}'`), slug);
  }
  assert.match(analytics, /'result_share_action', 'guide_link_open'\]/);
  assert.match(read('src/challenge-game/events.js'), /trackAnalyticsEvent\('guide_link_open'\)/);
});

test('Codex 19: 初対面の記事の末尾で、3問で完成できることを画面の言葉どおりに知らせる', () => {
  const html = read('guide/first-meeting-questions.html');
  assert.match(html, /3問答えたところで<span style="white-space:nowrap">「この3問でクイズを完成」<\/span>を押せば、<span style="white-space:nowrap">そのまま送れます。<\/span>/);
});

test('Gemini 12・13・14: パックのフッターと英・西・葡の作成ページに読みもの、カップル・職場の記事はテーマのパックへ', () => {
  for (const [locale, href] of [['ja', '/guide/'], ['en', '/en/guide/'], ['es', '/es/guide/'], ['pt', '/pt/guide/']]) {
    assert.ok(read(`src/content/copy-${locale}.js`).includes(`['${href}', `), locale);
  }
  for (const locale of ['en', 'es', 'pt']) assert.match(renderChallengeCopy(locale), new RegExp(`href="/${locale}/guide/"`), locale);
  const couple = read('guide/couple-quiz-questions.html');
  assert.match(couple, /href="\/challenge\?pack=values-future"/);
  assert.match(couple, /og:image" content="https:\/\/www\.streetboardgame\.com\/assets\/pack-share\/ja-values-future\.jpg/);
  const team = read('guide/team-icebreaker-quiz.html');
  assert.match(team, /href="\/challenge\?pack=easy-first-meeting"/);
  assert.doesNotMatch(team, /ogp-challenge-v4/);
});

test('Gemini 11: サイトマップの日付は、英・西・葡の読みもの・パックのページ・作成ページの本文の変化も追う', async () => {
  const { SOURCES } = await import('../../tools/update-sitemap-dates.mjs');
  for (const url of ['/en/guide/after-the-reveal-conversation-ideas', '/es/guide/', '/pt/challenge', '/challenge/library/my-manual', '/en/challenge/library/my-manual']) {
    assert.ok(SOURCES[ORIGIN + url], url);
  }
});
