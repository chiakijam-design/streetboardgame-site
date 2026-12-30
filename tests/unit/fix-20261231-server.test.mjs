// 2026-12-31 の見直し（サーバー側）の直しの試し。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../../_worker.js';
import { createAdminSession, generateAdminTotp } from '../../src/admin/auth.js';
import { AUTOMATIC_BOARD_POLICY, handleChallengeApi } from '../../src/challenge/api.js';
import { handleContactApi } from '../../src/contact/api.js';
import { runPrivacyCleanup } from '../../src/privacy/cleanup.js';
import { handleQuestionApi } from '../../src/questions/api.js';
import { buildQuestionBackupCsv } from '../../src/questions/export.js';

const ORIGIN = 'https://example.com';
const migration = (name) => readFileSync(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8');

function d1(db, { fail } = {}) {
  const prepare = (sql) => {
    const statement = db.prepare(sql);
    let values = [];
    const run = (kind) => { if (fail?.(sql)) throw new Error('D1_ERROR: busy'); return statement[kind](...values); };
    return {
      bind(...next) { values = next; return this; },
      async run() { return { meta: { changes: Number(run('run').changes) } }; },
      async all() { return { results: run('all') }; },
      async first() { return run('get') || null; },
    };
  };
  return { prepare, async batch(statements) { const out = []; for (const s of statements) out.push(await s.run()); return out; } };
}

async function operations() {
  const db = new DatabaseSync(':memory:');
  for (const name of ['0012_question_catalog_moderation', '0013_question_safety_reports']) db.exec(migration(name));
  const env = { REMOTE_DB: d1(db), LIVE_ADMIN_TOKEN: 'x'.repeat(40), LIVE_ADMIN_TOTP_SECRET: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', LIVE_ADMIN_SESSION_SECRET: 'y'.repeat(40) };
  const otp = await generateAdminTotp(env.LIVE_ADMIN_TOTP_SECRET);
  const login = await createAdminSession(new Request(`${ORIGIN}/api/questions/admin/session`, {
    method: 'POST', headers: { 'x-live-admin-token': env.LIVE_ADMIN_TOKEN, 'x-live-admin-otp': otp },
  }), env);
  const admin = { cookie: String(login.cookie).split(';', 1)[0], origin: ORIGIN, 'x-admin-csrf': login.csrfToken };
  const call = async (path, { method = 'GET', body, headers = {} } = {}) => {
    const response = await handleQuestionApi(new Request(ORIGIN + path, { method,
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.10', ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}) }), env, path);
    return { status: response.status, body: await response.json() };
  };
  const id = 'CUSREVIEW0001';
  const base = { title: '休みの日にしたいことは？', choices: ['寝る', '歩く', '読む', '作る', '話す'], category: 'みんなのお題', sourceKind: 'custom', sourceRef: id };
  const save = (body, target = id) => call(`/api/questions/admin/catalog/${target}`, { method: 'PUT', headers: admin, body: { ...base, ...body } });
  let device = 0;
  const report = (reason) => call(`/api/questions/catalog/${id}/report`, { method: 'POST', body: { reason, deviceId: `unit-reporter-${String(device += 1).padStart(6, '0')}` } });
  const status = () => db.prepare('SELECT status FROM question_catalog WHERE question_id = ?').get(id).status;
  return { db, id, save, report, status, call, admin };
}

const wait = () => new Promise((resolve) => { setTimeout(resolve, 5); });

test('公開に戻したお題は、見直しずみの通報では隠れず、そのあとの通報だけで数え直す', async () => {
  const { save, report, status } = await operations();
  const first = await save({ status: 'approved', updatedAt: 0 });
  assert.equal(first.status, 200);
  await wait();
  assert.equal((await report('bullying')).body.quarantined, true);
  assert.equal(status(), 'quarantined');
  // すでに隠れているお題への通報の返事も「隠れている」
  await wait();
  assert.equal((await report('other')).body.quarantined, true);
  await wait();
  // 運営が直して保留にし、読み直した画面から公開へ戻す
  const hidden = await save({ status: 'held', title: '休みの日は何をする？' });
  assert.equal(hidden.status, 200);
  await wait();
  assert.equal((await save({ status: 'approved', updatedAt: hidden.body.question.updatedAt })).status, 200);
  await wait();
  const one = await report('other');
  assert.deepEqual([one.body.reportCount, one.body.quarantined, status()], [1, false, 'approved']);
  await wait();
  const two = await report('other');
  assert.deepEqual([two.body.reportCount, two.body.quarantined, status()], [2, true, 'quarantined']);
});

test('公開したあとの重い理由の通報は、今までどおり1人で隠れる', async () => {
  const { save, report, status } = await operations();
  await save({ status: 'approved', updatedAt: 0 });
  await wait();
  await report('discrimination');
  const held = await save({ status: 'held' });
  await wait();
  await save({ status: 'approved', updatedAt: held.body.question.updatedAt });
  await wait();
  assert.equal((await report('sexual-content')).body.quarantined, true);
  assert.equal(status(), 'quarantined');
});

test('開いている間に通報で隠れたお題は、古い画面の保存で公開に戻らない（409）', async () => {
  const { save, report, status } = await operations();
  const opened = (await save({ status: 'approved', updatedAt: 0 })).body.question.updatedAt;
  await wait();
  await report('personal-information');
  const late = await save({ status: 'approved', title: '休みの日の過ごし方は？', updatedAt: opened });
  assert.deepEqual([late.status, late.body.error, status()], [409, 'question-catalog-conflict', 'quarantined']);
  // 更新時刻を送ってこない前の画面からも、隠れたお題は公開に戻さない。隠したままの保存はできる
  assert.equal((await save({ status: 'approved' })).status, 409);
  assert.equal(status(), 'quarantined');
  assert.equal((await save({ status: 'quarantined' })).status, 200);
  // 2人が同時に直したときも、あとの人の保存は断る。表にない標準のお題は 0 で保存できる
  const now = await save({ status: 'disabled' });
  assert.equal((await save({ status: 'held', updatedAt: now.body.question.updatedAt - 1 })).status, 409);
  assert.equal((await save({ status: 'disabled', sourceKind: 'static', sourceRef: 'Q001', updatedAt: 0 }, 'Q001')).status, 200);
});

test('お題の状態が知らない値・抜けた値なら保存しない（前は公開になった）', async () => {
  const { save, db } = await operations();
  for (const status of [undefined, '', 'aproved', 'pending']) {
    const result = await save({ status, updatedAt: 0 });
    assert.deepEqual([result.status, result.body.error], [400, 'question-status-invalid'], String(status));
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM question_catalog').get().n, 0);
});

test('運営の一覧は1000問を超えても古い行を落とさない', async () => {
  const { db, save, call, admin } = await operations();
  await save({ status: 'held', updatedAt: 0 });
  const insert = db.prepare(`INSERT INTO question_catalog (question_id, source_kind, source_ref, title, category, choices_json, status, use_challenge, use_live, created_at, updated_at)
    VALUES (?, 'static', ?, 'お題', 'みんなのお題', '["1","2","3","4","5"]', 'disabled', 0, 0, ?, ?)`);
  for (let i = 1; i <= 1100; i += 1) insert.run(`OLD${i}`, `OLD${i}`, i, i);
  const { body } = await call('/api/questions/admin/overview', { headers: admin });
  assert.equal(body.catalog.some((item) => item.id === 'OLD1'), true);
});

test('控えの CSV の言語は、日本語・英語のほかの言語も正しく書く', () => {
  const csv = buildQuestionBackupCsv([
    { id: 'CUS1', language: 'ja' }, { id: 'CUSEN2', language: 'en' }, { id: 'CUS3', language: 'es' }, { id: 'CUS4' },
  ].map((item) => ({ title: 't', choices: ['1', '2', '3', '4', '5'], ...item })));
  const lines = csv.split('\r\n').slice(1, 5);
  for (const [index, name] of ['日本語', '英語', 'スペイン語', '日本語'].entries()) assert.ok(lines[index].includes(name), `${index}: ${lines[index]}`);
});

function challenge(engine) {
  let db; let env;
  if (engine === 'KV') {
    const values = new Map();
    env = { CHALLENGE_KV: {
      async get(key, options) { const value = values.get(key); return value ? (options?.type === 'json' ? JSON.parse(value) : value) : null; },
      async put(key, value) { values.set(key, value); },
    } };
  } else {
    db = new DatabaseSync(':memory:');
    for (const name of ['0010_challenge_rooms', '0011_challenge_ranking_library', '0018_challenge_board_comments', '0029_challenge_auto_board', '0036_challenge_first_completed', '0037_challenge_group_links']) db.exec(migration(name));
    env = { REMOTE_DB: d1(db) };
  }
  const api = async (path, { method = 'POST', body, manage, token } = {}) => {
    const response = await handleChallengeApi(new Request(`https://example.test${path}`, { method,
      headers: { 'content-type': 'application/json', ...(manage ? { 'x-challenge-manage-token': manage } : {}), ...(token ? { 'x-challenge-participant-token': token } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) }), env, path);
    return { status: response.status, body: await response.json() };
  };
  const cards = [1, 2].map((n) => ({ id: `g${n}`, title: `お題${n}`, choices: ['A', 'B', 'C', 'D', 'E'] }));
  const make = async (creatorName) => (await api('/api/challenge/rooms', { body: { creatorName, cards, answers: [0, 0] } })).body;
  const join = async (room, name) => (await api(`/api/challenge/rooms/${room.code}/join`, { body: { name, boardPolicy: AUTOMATIC_BOARD_POLICY } })).body.participantToken;
  const answer = (room, token, questionIndex) => api(`/api/challenge/rooms/${room.code}/answer`, { body: { questionIndex, choice: 0 }, token });
  const finish = async (room, name) => { const token = await join(room, name); await answer(room, token, 0); await answer(room, token, 1); return token; };
  return { api, make, join, answer, finish };
}

for (const engine of ['KV', 'D1']) {
  test(`${engine}：「もう一度」の途中の人も、答え終えた人数から減らさない`, async () => {
    const { api, make, answer, finish } = challenge(engine);
    const room = await make('作った人');
    const token = await finish(room, '答えた人');
    const count = async () => (await api('/api/challenge/new-answers', { body: { rooms: [{ code: room.code, token: room.manageToken }] } })).body.rooms[0].completed;
    assert.equal(await count(), 1);
    assert.equal((await api(`/api/challenge/rooms/${room.code}/retry`, { body: {}, token })).status, 200);
    assert.equal(await count(), 1);
    await answer(room, token, 0);
    assert.equal(await count(), 1);
  });

  test(`${engine}：「もう一度」の返事が途切れて押し直しても進める。答え始めたあとは今までどおり断る`, async () => {
    const { api, make, answer, finish } = challenge(engine);
    const room = await make('作った人');
    const token = await finish(room, '答えた人');
    const retry = () => api(`/api/challenge/rooms/${room.code}/retry`, { body: {}, token });
    const first = await retry();
    const again = await retry();
    assert.deepEqual([first.status, again.status], [200, 200]);
    assert.deepEqual(again.body.participant.answers, first.body.participant.answers);
    await answer(room, token, 0);
    assert.equal((await retry()).status, 409);
  });

  test(`${engine}：別の仲間に入ったあとも、自分の仲間として並んだクイズは残る`, async () => {
    const { api, make, finish } = challenge(engine);
    const [a, b, c] = [await make('Aさん'), await make('Bさん'), await make('Cさん')];
    const share = (room, from, token) => api(`/api/challenge/rooms/${room.code}/group`, { body: { from: from.code }, manage: room.manageToken, token });
    const names = async (room) => ((await api(`/api/challenge/rooms/${room.code}/ranking`, { method: 'GET' })).body.group || []).map((item) => item.creatorName).sort();
    // 先に C が B の仲間になり、そのあと B が A の仲間に入る
    assert.equal((await share(c, b, await finish(b, 'Cさん'))).status, 200);
    assert.deepEqual(await names(b), ['Cさん']);
    assert.equal((await share(b, a, await finish(a, 'Bさん'))).status, 200);
    assert.deepEqual(await names(b), ['Cさん']);
    // A の一覧には、A の仲間に入った B だけ（C を勝手に広げない）
    assert.deepEqual(await names(a), ['Bさん']);
  });
}

test('お問い合わせは、送ったあとの印だけ失敗しても成功を返す（送り直しで2通にしない）', async (t) => {
  const db = new DatabaseSync(':memory:');
  db.exec(migration('0032_contact_messages'));
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 });
  t.after(() => { globalThis.fetch = original; });
  t.mock.method(console, 'error', () => {});
  const site = 'https://www.streetboardgame.com';
  const response = await handleContactApi(new Request(`${site}/api/contact`, { method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.10' },
    body: JSON.stringify({ name: '花子', email: 'hanako@example.com', message: '楽しかったです。', hp: '', elapsedMs: 8000, extra: { feedback_type: '感想' } }) }),
  { REMOTE_DB: d1(db, { fail: (sql) => /^UPDATE contact_messages/.test(sql.trim()) }), RESEND_API_KEY: 'test', CONTACT_NOTIFY_TO: 'operator@example.test' }, 1_800_000_000_000);
  assert.deepEqual([response.status, await response.json()], [200, { ok: true }]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM contact_messages').get().n, 1);
});

test('自動の掃除は、1つ失敗しても残りを続け、失敗は最後に知らせる', async () => {
  const done = [];
  const statement = (sql) => ({ bind() { return this; },
    async all() { throw new Error('D1_ERROR: busy'); },
    async run() { done.push(sql.match(/(?:FROM|UPDATE)\s+(\w+)/)[1]); return { meta: { changes: 1 } }; } });
  await assert.rejects(runPrivacyCleanup({ REMOTE_DB: { prepare: statement } }, 1_800_000_000_000), /privacy-cleanup-failed: .*busy/);
  assert.deepEqual(done.filter((table) => !table.startsWith('challenge')), ['rate_limits', 'admin_sessions', 'question_selection_events', 'contact_messages']);
});

test('運営の画面と API は、区切りを「%2F」などで書いた住所では開かない', async () => {
  const env = { ASSETS: { fetch: async () => new Response('<html>asset</html>', { headers: { 'content-type': 'text/html' } }) } };
  const status = async (path, host = 'www.streetboardgame.com') => (await worker.fetch(new Request(`https://${host}${path}`), env)).status;
  for (const path of ['/api/questions%2Fadmin/overview', '/api/questions/admin%2Foverview', '/api/questions/%61dmin/session', '/question%2Dops', '/question-op%73']) {
    assert.equal(await status(path), 404, path);
  }
  assert.notEqual(await status('/question-ops'), 404);
  assert.notEqual(await status('/api/questions/admin/overview'), 404);
});
