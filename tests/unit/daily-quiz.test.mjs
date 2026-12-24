// 1人で遊べる「みんなの答え当て」毎日3問（2026-12-24・改善案8）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAILY_COUNT, MIN_GAP, dailyQuestions, japanDay, pickDaily } from '../../src/daily-quiz/pick.js';
import { ANSWER_STATS } from '../../src/generated/answer-stats.js';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const pool = dailyQuestions(ANSWER_STATS);

test('1位がはっきりしたお題だけを使い、30日以上は同じお題が出ない', () => {
  assert.ok(pool.length >= 90, String(pool.length));
  for (const { id, top, choices } of pool) {
    assert.ok(top[0][1] - (top[1]?.[1] ?? 0) >= MIN_GAP, id);
    assert.equal(new Set(choices).size, 5, id);
    assert.ok(choices.includes(top[0][0]), id);
  }
  const day = japanDay(Date.parse('2026-12-24T12:00:00+09:00'));
  const month = Array.from({ length: 30 }, (_, index) => pickDaily(pool, day + index)).flat().map(({ id }) => id);
  assert.equal(new Set(month).size, 30 * DAILY_COUNT);
});

test('日本時間の0時に入れかわり、同じ日ならだれでも同じ3問', () => {
  const at = (value) => pickDaily(pool, japanDay(Date.parse(value))).map(({ id }) => id).join();
  assert.equal(at('2026-12-25T00:00:00+09:00'), at('2026-12-25T23:59:59+09:00'));
  assert.notEqual(at('2026-12-24T23:59:59+09:00'), at('2026-12-25T00:00:00+09:00'));
  assert.equal(pickDaily(pool.slice(0, 2), 5).length, 2);
  assert.equal(pickDaily(pool, -4).filter(Boolean).length, 3);
});

test('ページのお題には非公開にしたとき外れる印があり、選んだ答えをサーバーへ送らない', () => {
  const html = read('guide/daily-quiz.html');
  assert.equal((html.match(/<li data-qid="[^"]+" data-daily="/g) || []).length, pool.length);
  assert.match(html, /<script defer data-build-entry="daily_quiz" src="\/dist\/daily_quiz-[A-Z0-9]+\.js">/);
  assert.doesNotMatch(html, /undefined|NaN/);
  assert.doesNotMatch(read('src/daily-quiz/daily_quiz.js'), /fetch\(|sendBeacon|XMLHttpRequest|adsbygoogle/);
});
