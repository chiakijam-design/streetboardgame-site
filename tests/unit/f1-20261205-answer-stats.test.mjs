// 2026-12-05（F1 Gemini 1）：「みんなの答え」の3人のまとまりが、再挑戦で入れ替わらないことを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aggregateAnswerStats } from '../../src/challenge/api.js';
import { completionBoardUpdate } from '../../src/db/challenge-participants.js';

const cards = [{ choices: ['a', 'b', 'c', 'd', 'e'] }, { choices: ['a', 'b', 'c', 'd', 'e'] }];
const person = (name, answers, completedAt, firstCompletedAt = completedAt) => ({ name, answers, completedAt, firstCompletedAt });

test('Gemini 1: 1人が再挑戦しても、まとまりは初めて答え終えた順の3人のまま（4人目の答えを差し引きで分からせない）', () => {
  const B = person('B', [1, 1], 2000);
  const C = person('C', [2, 2], 3000);
  const D = person('D', [4, 3], 4000);
  const before = aggregateAnswerStats(cards, [person('A', [0, 0], 1000), B, C, D]);
  assert.equal(before.counted, 3);
  // 再挑戦の途中（答えが空）：数える3人の1人が途中なので割合を出さない（B・C・D に入れ替えない）
  const retrying = aggregateAnswerStats(cards, [person('A', null, null, 1000), B, C, D]);
  assert.equal(retrying.questions, null);
  // 再挑戦が終わると答え終えた時刻は新しくなるが、初めて答え終えた時刻は 1000 のまま。D は入らない
  const after = aggregateAnswerStats(cards, [person('A', [3, 4], 5000, 1000), B, C, D]);
  assert.equal(after.counted, 3);
  const sum = (stats, question) => stats.questions[question].counts;
  assert.equal(sum(after, 0)[4], 0, 'D の答え（1問目 e）は数えない');
  assert.equal(sum(after, 0)[3], 1, 'A の新しい答え（1問目 d）を数える');
});

test('Gemini 1: 初めて答え終えた時刻の列は足すだけの移行で、完了のときに一度だけ入る', () => {
  const migration = readFileSync(new URL('../../migrations/0036_challenge_first_completed.sql', import.meta.url), 'utf8');
  assert.match(migration, /ALTER TABLE challenge_participants ADD COLUMN first_completed_at INTEGER;/);
  assert.doesNotMatch(migration.replace(/^--.*$/gm, ""), /b(?:UPDATE|DELETE|DROP)b/i);
  assert.match(completionBoardUpdate(5, 1000).sql, /first_completed_at = COALESCE\(first_completed_at, \?\)/);
  assert.deepEqual(completionBoardUpdate(5, null), { sql: '', bindings: [] });
});
