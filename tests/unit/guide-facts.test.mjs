// 2026-12-26：手書きの読みものに付ける本物の集計（tools/build-guide-facts.mjs）と、外国語の「40の質問」の集計。
import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { applyGuideFacts, intlStats, isHandWritten } from '../../tools/build-guide-facts.mjs';
import { ANSWER_STATS } from '../../src/generated/answer-stats.js';
import { INTL_ANSWER_STATS } from '../../src/generated/intl-answer-stats.js';
import { INTL_STATS_MAP } from '../../src/content/intl-stats-map.js';
import { PACK_QUESTIONS } from '../../src/generated/pack-questions.js';
import { intlStatsNote, renderIntlGuide } from '../../src/content/search-copy.js';

const root = new URL('../../', import.meta.url);
const guides = (await readdir(new URL('guide/', root))).filter(isHandWritten);

test('読みものの数字は今の集計と同じ。集計のないお題には数字を出さず、数字があるページには期間と数え方の説明がある', async () => {
  let facts = 0;
  for (const name of guides) {
    const html = await readFile(new URL('guide/' + name, root), 'utf8');
    assert.equal(applyGuideFacts(html, name), html, `${name}：pnpm run build が要る`);
    for (const [, id, body] of html.matchAll(/<li data-qid="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)) {
      if (!body.includes('class="q-fact"')) continue;
      facts += 1;
      assert.ok(body.includes(`${ANSWER_STATS[id][2][0][1]}%`) && body.includes(`友だちが当てた割合：${ANSWER_STATS[id][3]}%`), `${name} ${id}`);
    }
    assert.equal(html.split('class="q-fact-source"').length - 1, html.includes('class="q-fact"') ? 1 : 0, name);
  }
  assert.ok(facts >= 60, String(facts));
});

test('本文の「当たりやすい」「外れやすい」が数字と食いちがったら、組み立てを止める', () => {
  const stats = { A: ['お題', 40, [['犬', 60]], 40, ['犬', '猫', '鳥', '魚', '虫']] }, period = ['2026-11-24', '2026-12-24'];
  const item = (expect) => `<ul><li data-qid="A" data-expect="${expect}">お題</li></ul>`;
  assert.throws(() => applyGuideFacts(item('high'), 'x.html', stats, period), /40%/);
  assert.throws(() => applyGuideFacts(item('low'), 'x.html', stats, period), /40%/);
  assert.throws(() => applyGuideFacts('<span data-hit-of="B">1%</span>', 'x.html', stats, period), /B/);
  const once = applyGuideFacts('<ul><li data-qid="A">お題</li><li data-qid="B">別</li></ul>', 'x.html', stats, period);
  assert.equal(once.split('class="q-fact"').length - 1, 1);
  assert.equal(applyGuideFacts(once, 'x.html', stats, period), once);
});

test('説明用の画面の写しは、ファイルがあり、大きさと説明の文が付いている', async () => {
  let count = 0;
  for (const name of guides) {
    const html = await readFile(new URL('guide/' + name, root), 'utf8');
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      count += 1;
      assert.match(tag, /width="585" height="1140" alt="[^"]{15,}" loading="lazy"/, name);
      await access(new URL('.' + tag.match(/src="([^"?]+)/)[1], root));
    }
  }
  assert.equal(count, 6);
});

test('外国語の「40の質問」は、対応するお題の集計だけを、日本語版の数字だと書いて出す', () => {
  assert.deepEqual(INTL_ANSWER_STATS, intlStats());
  const questions = Object.fromEntries(['en', 'es', 'pt'].map((locale) => [locale, Object.fromEntries(Object.values(PACK_QUESTIONS).flatMap((pack) => pack[locale]).map((question) => [question.id, question]))]));
  for (const id of Object.keys(INTL_STATS_MAP)) for (const locale of ['en', 'es', 'pt']) assert.equal(questions[locale][id]?.choices.length, 5, `${locale} ${id}`);
  for (const [locale, word] of [['en', 'Japanese version'], ['es', 'versión japonesa'], ['pt', 'versão japonesa']]) {
    const html = renderIntlGuide(locale, 'questions');
    assert.match(intlStatsNote(locale), new RegExp(word));
    assert.ok(html.includes(word) && html.split('class="wata-guide__stats"').length - 1 >= 15, locale);
    assert.ok(html.includes(`${questions[locale].ENQ416.choices[INTL_ANSWER_STATS.ENQ416[0]]} (${INTL_ANSWER_STATS.ENQ416[1]}%)`) || !html.includes('data-qid="ENQ416"'), locale);
    assert.ok(!renderIntlGuide(locale, 'people').includes('wata-guide__stats"'), locale);
  }
});
