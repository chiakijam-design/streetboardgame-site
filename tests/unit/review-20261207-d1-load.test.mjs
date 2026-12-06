// 2026-12-07（Fable 5.2 の見直し 高1・高2）：お題一覧と回数制限で D1 の無料枠を使い切らない
import test from 'node:test';
import assert from 'node:assert/strict';
import { enforceChallengeRateLimit } from '../../src/challenge/rate-limit.js';

test('回数制限の仕組み（RL_120）があれば D1 に書かず、そちらで数える', async () => {
  const keys = [];
  let d1 = 0;
  const env = { SENDER_KEY_SECRET: 'x'.repeat(32), RL_120: { limit: async ({ key }) => { keys.push(key); return { success: keys.length <= 2 }; } }, REMOTE_DB: { prepare() { d1++; return { bind() { return this; }, run: async () => ({}), first: async () => ({ request_count: 1 }) }; } } };
  await enforceChallengeRateLimit(env, '203.0.113.5', 'join', 120);
  await enforceChallengeRateLimit(env, '203.0.113.5', 'join', 120);
  await assert.rejects(enforceChallengeRateLimit(env, '203.0.113.5', 'join', 120), (e) => e.status === 429);
  assert.equal(d1, 0, 'D1 は使わない');
  assert.ok(keys.every((k) => k.startsWith('challenge:join:') && !k.includes('203.0.113.5')), '生の IP は使わない');
});

test('運営のログイン（admin-auth）は今までどおり D1 で正確に数える', async () => {
  let d1 = 0, rl = 0;
  const env = { SENDER_KEY_SECRET: 'x'.repeat(32), RL_30: { limit: async () => { rl++; return { success: true }; } }, REMOTE_DB: { prepare() { d1++; return { bind() { return this; }, run: async () => ({}), first: async () => ({ request_count: 1 }) }; } } };
  await enforceChallengeRateLimit(env, '203.0.113.5', 'admin-auth', 10);
  assert.ok(d1 > 0);
  assert.equal(rl, 0);
});
