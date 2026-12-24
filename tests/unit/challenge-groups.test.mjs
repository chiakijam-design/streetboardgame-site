// 「この仲間のクイズ」（2026-12-24・改善案10）：押した人のクイズだけが、同じ仲間のボードに並ぶ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { AUTOMATIC_BOARD_POLICY, handleChallengeApi } from '../../src/challenge/api.js';
import { groupQuizzes } from '../../src/challenge/groups.js';

function fixture(engine) {
  if (engine === 'KV') {
    const values = new Map();
    return { env: { CHALLENGE_KV: {
      async get(key, options) { const value = values.get(key); return value ? (options?.type === 'json' ? JSON.parse(value) : value) : null; },
      async put(key, value) { values.set(key, value); },
    } } };
  }
  const db = new DatabaseSync(':memory:');
  for (const name of ['0010_challenge_rooms', '0011_challenge_ranking_library', '0018_challenge_board_comments', '0029_challenge_auto_board', '0036_challenge_first_completed', '0037_challenge_group_links']) {
    db.exec(readFileSync(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8'));
  }
  return { db, env: { REMOTE_DB: { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind: (...args) => ({
      async run() { return { meta: { changes: Number(statement.run(...args).changes) } }; },
      async first() { return statement.get(...args) || null; },
      async all() { return { results: statement.all(...args) }; },
    }) };
  } } } };
}

function client(env) {
  const api = async (path, { method = 'GET', body, manage, token } = {}) => {
    const response = await handleChallengeApi(new Request(`https://example.test${path}`, { method,
      headers: { 'content-type': 'application/json', ...(manage ? { 'x-challenge-manage-token': manage } : {}), ...(token ? { 'x-challenge-participant-token': token } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) }), env, path);
    return { status: response.status, body: await response.json() };
  };
  const make = async (name) => {
    const cards = [{ id: 'g1', title: 'お題', choices: ['A', 'B', 'C', 'D', 'E'] }];
    return (await api('/api/challenge/rooms', { method: 'POST', body: { creatorName: name, cards, answers: [0] } })).body;
  };
  const answer = async (room, name, finish = true) => {
    const path = `/api/challenge/rooms/${room.code}`;
    const { participantToken } = (await api(`${path}/join`, { method: 'POST', body: { name, boardPolicy: AUTOMATIC_BOARD_POLICY } })).body;
    if (finish) assert.equal((await api(`${path}/answer`, { method: 'POST', body: { questionIndex: 0, choice: 0 }, token: participantToken })).status, 200);
    return participantToken;
  };
  const share = (room, from, token, method = 'POST') => api(`/api/challenge/rooms/${room.code}/group`, { method, body: method === 'POST' ? { from: from.code } : undefined, manage: room.manageToken, token });
  const names = async (room) => ((await api(`/api/challenge/rooms/${room.code}/ranking`)).body.group || []).map(({ creatorName }) => creatorName).sort();
  return { api, make, answer, share, names };
}

for (const engine of ['KV', 'D1']) {
  test(`${engine}：押したクイズだけが並び、仲間の仲間も同じ一覧に入り、外せる`, async () => {
    const { env } = fixture(engine);
    const { api, make, answer, share, names } = client(env);
    const first = await make('はじめの人');
    const second = await make('二人目');
    const third = await make('三人目');
    assert.equal((await api(`/api/challenge/rooms/${first.code}/ranking`)).body.group, undefined);
    const secondToken = await answer(first, '二人目');
    assert.deepEqual(await names(first), []); // 作っただけ・答えただけでは並ばない
    assert.deepEqual((await share(second, first, secondToken)).body, { groupShared: true, group: [] });
    assert.deepEqual(await names(first), ['二人目']);
    assert.deepEqual(await names(second), []); // もとのクイズは、その人が押していないので並ばない
    const thirdToken = await answer(second, '三人目');
    assert.equal((await share(third, second, thirdToken)).status, 200);
    assert.deepEqual(await names(first), ['三人目', '二人目'].sort());
    assert.deepEqual(await names(second), ['三人目']);
    const manage = (await api(`/api/challenge/rooms/${second.code}/manage`, { manage: second.manageToken })).body;
    assert.equal(manage.groupShared, true);
    assert.deepEqual(Object.keys(manage.group[0]).sort(), ['code', 'creatorName', 'questionCount']);
    const result = (await api(`/api/challenge/rooms/${first.code}/result`, { token: secondToken })).body;
    assert.equal(result.group.length, 2);
    assert.deepEqual((await share(second, first, undefined, 'DELETE')).body.groupShared, false);
    assert.deepEqual(await names(first), ['三人目']);
    assert.equal((await api(`/api/challenge/rooms/${second.code}/manage`, { manage: second.manageToken })).body.groupShared, undefined);
  });

  test(`${engine}：最後まで答えた人・作った人でなければ並べられない。悪い名前は並べない`, async () => {
    const { env } = fixture(engine);
    const { api, make, answer, share, names } = client(env);
    const first = await make('はじめの人');
    const second = await make('二人目');
    const token = await answer(first, '途中の人', false);
    assert.equal((await share(second, first, token)).status, 403);
    assert.equal((await share(second, first, undefined)).status, 403);
    const done = await answer(first, '答えた人');
    assert.equal((await api(`/api/challenge/rooms/${second.code}/group`, { method: 'POST', body: { from: first.code }, manage: 'a'.repeat(48), token: done })).status, 403);
    assert.equal((await share(second, second, done)).status, 404);
    assert.equal((await share(second, { code: 'ZZZZZZZZ' }, done)).status, 404);
    const bad = await make('ブス');
    assert.equal((await share(bad, first, done)).status, 400);
    assert.deepEqual(await names(first), []);
  });
}

test('表が読めないときは一覧を出さないだけで、ボードは今までどおり動く', async () => {
  assert.deepEqual(await groupQuizzes({ REMOTE_DB: { prepare() { throw new Error('no such table'); } } }, 'ABCD2345'), []);
});

test('期限の切れたクイズは並ばない（D1）', async () => {
  const { env, db } = fixture('D1');
  const { make, answer, share, names } = client(env);
  const first = await make('はじめの人');
  const second = await make('二人目');
  await share(second, first, await answer(first, '二人目'));
  assert.deepEqual(await names(first), ['二人目']);
  db.prepare('UPDATE challenge_rooms SET expires_at = 1 WHERE code = ?').run(second.code);
  assert.deepEqual(await names(first), []);
});
