// 「みんなの答え」の集計ページ（2026-12-24・改善案9）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANSWER_ARTICLES } from '../../src/content/answer-articles.js';
import { ANSWER_COPY } from '../../src/content/answer-copy.js';
import { ANSWER_GROUPS } from '../../src/content/answer-groups.js';
import { ANSWER_STATS } from '../../src/generated/answer-stats.js';
import { scanQuestionSafety } from '../../src/questions/safety.js';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('数字は、出題者30件以上・3つまで・8件以上の選択肢だけで、名前や回答の中身を持たない', () => {
  for (const [id, row] of Object.entries(ANSWER_STATS)) {
    const [title, total, top, hit, choices] = row;
    assert.equal(row.length, 5, id);
    assert.ok(title && total >= 30 && hit >= 0 && hit <= 100, id);
    assert.ok(top.length >= 1 && top.length <= 3 && choices.length === 5, id);
    for (const [choice, share] of top) assert.ok(choices.includes(choice) && share >= Math.round(8 / total * 100), `${id} ${choice}`);
  }
  const picks = read('tools/answer-stats/picks.sql') + read('tools/answer-stats/hits.sql');
  assert.doesNotMatch(picks, /creator_name|\bname\b/);
  assert.match(picks, /USR%/); // 自由に書いた問題は読まない
});

test('お題は1つのページにだけ出し、性的なお題や、割りふっていないお題は出さない', () => {
  const ids = ANSWER_GROUPS.flatMap((group) => group.ids);
  assert.equal(new Set(ids).size, ids.length);
  for (const [id, [title, , , , choices]] of Object.entries(ANSWER_STATS)) {
    assert.ok(ids.includes(id), id);
    assert.deepEqual(scanQuestionSafety({ title, choices }).moderationFlags, [], `${id} ${title}`);
  }
});

test('ページは今の数字から作ったもので、お題の行には非公開にしたとき外れる印がある', () => {
  for (const group of ANSWER_GROUPS) {
    const html = read(`guide/${group.slug}.html`);
    assert.ok(ANSWER_COPY[group.slug], group.slug);
    for (const id of group.ids.filter((id) => ANSWER_STATS[id])) {
      const item = html.match(new RegExp(`<li data-qid="${id}"><h3>[\\s\\S]*?</li>`))?.[0] || '';
      assert.ok(item.includes(`${ANSWER_STATS[id][1]}人の答え`) && item.includes(`割合 ${ANSWER_STATS[id][3]}%`), `${group.slug} ${id}`);
    }
    assert.doesNotMatch(html, /undefined|NaN/);
  }
  const hub = read('guide/answers.html');
  for (const { slug } of [...ANSWER_GROUPS, ...ANSWER_ARTICLES]) assert.ok(hub.includes(`href="/guide/${slug}"`), slug);
});
