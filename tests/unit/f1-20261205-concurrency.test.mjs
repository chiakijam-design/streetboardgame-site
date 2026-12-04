// 2026-12-05（F1 の見直し）：同時に届いたとき・途中で失敗したときに数や部屋がずれない直しを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleQuestionApi } from '../../src/questions/api.js';
import { handleChallengeApi } from '../../src/challenge/api.js';
import { handleContactApi } from '../../src/contact/api.js';
import { ensureQuestionTrendSchema } from '../../src/questions/trends.js';
import { rememberShareArrival, shareVia } from '../../src/analytics/client-share-funnel.js';
import { migratedD1, d1Adapter } from '../helpers/golden.mjs';

const ORIGIN = 'https://www.streetboardgame.com';
const SECRET = 'f1-test-session-secret-which-is-longer-than-32-chars';
const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const json = (path, body, headers = {}) => new Request(ORIGIN + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': '192.0.2.80', ...headers },
  body: JSON.stringify(body),
});

test('Codex 11: 合計の更新が失敗しても記録だけが残らず、再送で1回だけ数える。同じ操作の再送は数えない', async () => {
  const { sqlite, db } = migratedD1();
  let failStats = true;
  const flaky = {
    ...db,
    prepare(sql) {
      const statement = db.prepare(sql);
      if (failStats && /INSERT INTO question_selection_stats/.test(sql)) {
        statement.run = async () => { throw new Error('D1_ERROR: stats write failed'); };
      }
      return statement;
    },
    batch: db.batch,
  };
  const env = { REMOTE_DB: flaky, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const session = await (await handleQuestionApi(json('/api/questions/selection-session', { deviceId: 'device-f1-0123456789abcdef' }), env, '/api/questions/selection-session')).json();
  const send = () => handleQuestionApi(json('/api/questions/selection-events', { sessionToken: session.sessionToken || session.token, questionId: 'Q001', mode: 'challenge', event: 'shown' }), env, '/api/questions/selection-events');
  const failed = await send();
  assert.equal(failed.status, 500);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM question_selection_events').get().n, 0);
  failStats = false;
  const ok = await send();
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { recorded: true });
  const again = await send();
  assert.deepEqual(await again.json(), { recorded: false, duplicate: true });
  assert.equal(sqlite.prepare("SELECT shown_count n FROM question_selection_stats WHERE question_id = 'Q001' AND mode = 'challenge'").get().n, 1);
});

test('Codex 12: 通知の残りが1枠のとき、同時に2件届いても枠を取れるのは1件だけ（両方とも見送らない）', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(read('migrations/0032_contact_messages.sql'));
  const NOW = 1_800_000_000_000;
  const insert = sqlite.prepare("INSERT INTO contact_messages (id, site, created_at, name, email, message, extra_json, verdict, mail_status) VALUES (?, 'wata', ?, '', '', 'x', '{}', 'ok', 'sent')");
  for (let i = 0; i < 79; i += 1) insert.run(`old-${i}`, NOW - 1000 - i);
  const env = { REMOTE_DB: d1Adapter(sqlite) };
  const body = { name: '', email: '', message: '同時の問い合わせ', hp: '', elapsedMs: 8000, extra: {} };
  const send = (ip) => handleContactApi(new Request(`${ORIGIN}/api/contact`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env, NOW);
  const responses = await Promise.all([send('192.0.2.91'), send('192.0.2.92')]);
  assert.deepEqual(responses.map((response) => response.status), [200, 200]);
  const statuses = sqlite.prepare("SELECT mail_status FROM contact_messages WHERE id NOT LIKE 'old-%' ORDER BY mail_status").all().map((row) => row.mail_status);
  // 送り先が設定されていない試験なので、枠を取った1件は failed（枠を使った扱い）、もう1件は skipped_limit
  assert.deepEqual(statuses, ['failed', 'skipped_limit']);
});

test('Codex 14: 発行の返事が途切れて押し直しても、同じ内容なら同じ部屋・同じ管理の鍵が返り、部屋も集計も1つ', async () => {
  const { sqlite, db } = migratedD1();
  const env = { REMOTE_DB: db, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const cards = Array.from({ length: 3 }, (_, i) => ({ id: `Q00${i + 1}`, sourceId: `Q00${i + 1}`, category: '', title: `お題${i}`, choices: ['a', 'b', 'c', 'd', 'e'] }));
  const body = { creatorName: 'ちあき', cards, answers: [0, 1, 2], createKey: 'f1retrykey0123456789abcdef0123456789abcdef' };
  const create = (payload) => handleChallengeApi(json('/api/challenge/rooms', payload), env, '/api/challenge/rooms');
  const first = await (await create(body)).json();
  const second = await (await create(body)).json();
  assert.equal(second.code, first.code);
  assert.equal(second.manageToken, first.manageToken);
  assert.match(first.manageToken, /^[a-f0-9]{48}$/);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM challenge_rooms').get().n, 1);
  const changed = await (await create({ ...body, answers: [1, 1, 1] })).json();
  assert.notEqual(changed.code, first.code);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM challenge_rooms').get().n, 2);
  const plain = await (await create({ ...body, createKey: undefined })).json();
  assert.match(plain.code, /^[A-Z2-9]{8}$/);
  const client = read('src/challenge-game/actions/creator.js');
  assert.match(client, /const createKey = state\.createKey \|\| newCreateKey\(\);/);
  assert.match(read('src/challenge-game/storage.js'), /createKey: value\.createKey/);
});

test('Gemini 5: 表づくりが一度失敗しても覚えずに次でやり直す（途中の処理を共有しない）', async () => {
  let calls = 0;
  let fail = true;
  const database = { prepare: () => ({ run: async () => { calls += 1; if (fail) throw new Error('temporary'); return {}; } }) };
  await assert.rejects(ensureQuestionTrendSchema({ REMOTE_DB: database }));
  fail = false;
  assert.equal(await ensureQuestionTrendSchema({ REMOTE_DB: database }), true);
  const afterSuccess = calls;
  assert.equal(await ensureQuestionTrendSchema({ REMOTE_DB: database }), true);
  assert.equal(calls, afterSuccess);
  for (const file of ['src/questions/trends.js', 'src/db/question-schema.js', 'src/admin/auth.js']) {
    assert.match(read(file), /new WeakSet\(\)/, file);
    assert.doesNotMatch(read(file), /SchemaByDatabase = new WeakMap|schemaReadyByDatabase = new WeakMap/, file);
  }
});

test('Gemini 8: 共有の記録の API はほかのサイトからの送信を断り、小文字の部屋番号でも同じ部屋として覚える', async () => {
  const env = { REMOTE_DB: migratedD1().db, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const foreign = await handleChallengeApi(json('/api/challenge/funnel', { step: 'arrived', channel: 'line', locale: 'ja' }, { origin: 'https://evil.example' }), env, '/api/challenge/funnel');
  assert.equal(foreign.status, 403);
  const tooLong = await handleChallengeApi(json('/api/challenge/funnel', { step: 'arrived', channel: 'line', locale: 'ja', pad: 'x'.repeat(200) }), env, '/api/challenge/funnel');
  assert.equal(tooLong.status, 400);
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
  assert.equal(rememberShareArrival('?room=abcd2345&utm_source=line', storage), 'line');
  assert.equal(shareVia(storage, 'ABCD2345', 'arrived'), 'line');
  const api = read('src/challenge/api.js');
  assert.match(api, /request\.method === 'DELETE'\) \{\n[^\n]*\n\s+await enforceChallengeRateLimit\(env, request\.headers\.get\('CF-Connecting-IP'\), 'ranking'/);
});
