// 2026-12-07（Fable 5.2 の見直し 中4）：クイズの発行（quiz_created）と、名前や答えを含まない数字の値だけを GA4 へ通す
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
test('analytics.js は quiz_created と数字の値（問題の数・点数・再挑戦）を通す', () => {
  const a = read('analytics.js');
  assert.ok(a.includes("'game_result', 'quiz_created', 'share'"));
  assert.ok(a.includes("['question_count', 'score'].forEach") && a.includes("typeof params.replay === 'boolean'"));
});
test('クイズを発行できたら quiz_created を送る（名前やお題は送らない）', () => {
  const c = read('src/challenge-game/actions/creator.js');
  assert.ok(c.includes("trackAnalyticsEvent('quiz_created', { game_type: 'challenge', play_mode: 'async', player_role: 'creator', question_count: cards.length });"));
});
