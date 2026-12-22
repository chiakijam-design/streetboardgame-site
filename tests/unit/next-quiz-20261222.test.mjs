// 2026-12-22（広がりの直し）：答え終わりから次のクイズを作る入口・送り返しと再送の一言・数え方。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { NEXT_QUIZ_COPY, nextQuizCopy } from '../../src/i18n/next-quiz-copy.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { jaPhraseHtml } from '../../src/i18n/question-consent-copy.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('一言は34言語とも3つそろい、日本語のまま残らない', () => {
  assert.deepEqual(Object.keys(NEXT_QUIZ_COPY).sort(), [...TARGET_LOCALES].sort());
  for (const locale of TARGET_LOCALES) for (const key of ['back', 'resend', 'themes']) {
    const text = nextQuizCopy(locale, key);
    assert.ok(text && text.length > 3, `${locale} ${key}`);
    if (locale !== 'ja') assert.doesNotMatch(text, /[ぁ-んァ-ヶ]/, `${locale} ${key}`);
  }
  for (const key of ['back', 'resend']) assert.match(jaPhraseHtml('ja', nextQuizCopy('ja', key)), /^<span style="display:inline-block">/);
});

test('GA4 に送るのは決まった4つの名前と、same・fresh の印だけ', () => {
  const analytics = read('analytics.js');
  const names = new RegExp(analytics.match(/var nextQuiz = \/(.+?)\/\.test\(name\)/)[1]);
  for (const step of ['seen', 'start', 'created', 'shared']) assert.ok(names.test(`next_quiz_${step}`), step);
  for (const other of ['next_quiz_', 'next_quiz_jump', 'next_quiz_name', 'xnext_quiz_seen', 'next_quiz_seen_ABCD23EF']) assert.ok(!names.test(other), other);
  assert.match(analytics, /params\.action === 'same' \|\| params\.action === 'fresh'/);
  const client = read('src/challenge-game/analytics.js');
  assert.match(client.slice(client.indexOf('function trackNextQuiz'), client.indexOf('let nextQuizObserver')), /\{ game_type: 'challenge', \.\.\.\(from \? \{ action: from \} : \{\}\) \}/);
});

test('「私のことも当ててみて」から作り終えた数の SQL は、合計だけを返す', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE challenge_rooms (code TEXT, cards_json TEXT, created_at INTEGER)');
  const add = db.prepare('INSERT INTO challenge_rooms VALUES (?, ?, ?)');
  const cards = (...titles) => JSON.stringify(titles.map((title) => ({ title })));
  const day = Date.parse('2026-12-21T03:00:00Z');
  add.run('A', cards('一', '二'), day); add.run('B', cards('一', '二'), day + 1000); add.run('C', cards('三'), day + 2000); add.run('D', cards('二', '一'), day + 3000);
  const sql = read('tools/query-next-quiz.sql');
  assert.deepEqual({ ...db.prepare(sql).get() }, { week_start_jst: '2026-12-21', rooms: 4, same_questions_as_earlier: 1 });
  assert.doesNotMatch(sql, /creator_name|answer_key|token/);
});
