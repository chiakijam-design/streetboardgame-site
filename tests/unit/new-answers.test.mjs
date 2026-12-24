// 作った人への「新しく◯人が答えました」（2026-12-24・改善案11）
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { AUTOMATIC_BOARD_POLICY, handleChallengeApi } from '../../src/challenge/api.js';
import { countNewAnswers } from '../../src/platform/new-answers.js';

function d1() {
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
function kv() {
  const values = new Map();
  return { env: { CHALLENGE_KV: {
    async get(key, options) { const value = values.get(key); return value ? (options?.type === 'json' ? JSON.parse(value) : value) : null; },
    async put(key, value) { values.set(key, value); },
  } } };
}

for (const [engine, make] of [['KV', kv], ['D1', d1]]) {
  test(`${engine}：鍵の合うクイズの、答え終えた人数だけを返す`, async () => {
    const { env, db } = make();
    const api = async (path, body, token) => {
      const response = await handleChallengeApi(new Request(`https://example.test${path}`, { method: 'POST', body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', ...(token ? { 'x-challenge-participant-token': token } : {}) } }), env, path);
      return { status: response.status, body: await response.json() };
    };
    const cards = [{ id: 'n1', title: 'お題', choices: ['A', 'B', 'C', 'D', 'E'] }];
    const rooms = [];
    for (const creatorName of ['作った人', '別の人']) rooms.push((await api('/api/challenge/rooms', { creatorName, cards, answers: [0] })).body);
    const [mine, other] = rooms;
    const path = `/api/challenge/rooms/${mine.code}`;
    for (const [name, finish] of [['答えた人', true], ['途中の人', false]]) {
      const { participantToken } = (await api(`${path}/join`, { name, boardPolicy: AUTOMATIC_BOARD_POLICY })).body;
      if (finish) await api(`${path}/answer`, { questionIndex: 0, choice: 0 }, participantToken);
    }
    const ask = async (list) => (await api('/api/challenge/new-answers', { rooms: list })).body;
    assert.deepEqual(await ask([{ code: mine.code, token: mine.manageToken }, { code: other.code, token: other.manageToken }].reverse()).then(({ rooms: list }) => list.sort((a, b) => b.completed - a.completed)),
      [{ code: mine.code, completed: 1 }, { code: other.code, completed: 0 }]);
    assert.deepEqual(await ask([{ code: mine.code, token: other.manageToken }]), { rooms: [] });
    for (const bad of [null, 'x', [], [{ code: mine.code }], [{ code: "A' OR 1=1", token: mine.manageToken }], [null]]) assert.deepEqual(await ask(bad), { rooms: [] });
    if (db) {
      db.prepare('UPDATE challenge_rooms SET expires_at = 1').run();
      assert.deepEqual(await ask([{ code: mine.code, token: mine.manageToken }]), { rooms: [] });
    }
  });
}

test('増えた人数だけを数え、見た記録のないクイズは数えない', () => {
  const rooms = [{ code: 'AAAAAAAA', completed: 5 }, { code: 'BBBBBBBB', completed: 2 }, { code: 'CCCCCCCC', completed: 9 }];
  assert.deepEqual(countNewAnswers(rooms, { AAAAAAAA: 2, BBBBBBBB: 1 }), { total: 4, code: 'AAAAAAAA' });
  assert.equal(countNewAnswers(rooms, {}), null);
  assert.equal(countNewAnswers(rooms, { AAAAAAAA: 5, BBBBBBBB: 7 }), null);
  assert.equal(countNewAnswers([], { AAAAAAAA: 1 }), null);
});
