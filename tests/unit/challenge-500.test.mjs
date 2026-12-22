// 2026-12-22（本人の指示「適切な上限に変えて」・500は担当が決めた数）：1つのクイズに参加できるのは500人まで。順位は上位100人＋自分の順位＋全体の人数。割合は全員分。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blockNetwork, migratedD1 } from '../helpers/golden.mjs';
import { handleChallengeApi, CHALLENGE_BOARD_ROWS, CHALLENGE_KV_MAX_PARTICIPANTS, CHALLENGE_MAX_PARTICIPANTS } from '../../src/challenge/api.js';
import { BOARD_LIMIT_COPY, boardLimitCopy } from '../../src/i18n/board-limit-copy.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';

const ORIGIN = 'https://www.streetboardgame.com';
const cards = [0, 1].map((index) => ({ id: `big${index}`, title: `大人数の問題${index + 1}`, choices: ['ア', 'イ', 'ウ', 'エ', 'オ'] }));

function client(env) {
  return async (method, path, body, headers = {}) => {
    const response = await handleChallengeApi(new Request(ORIGIN + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }), env, path);
    return { status: response.status, json: await response.json() };
  };
}

test('500人まで参加でき、501人目は断る。順位は100人ずつ・自分の順位と全体の人数つき、割合と管理は全員分', async () => {
  const unblock = blockNetwork();
  const { sqlite, db } = migratedD1();
  try {
    assert.equal(CHALLENGE_MAX_PARTICIPANTS, 500);
    const call = client({ REMOTE_DB: db });
    const { json: room } = await call('POST', '/api/challenge/rooms', { creatorName: '人気の人', cards, answers: [0, 0] });
    const base = `/api/challenge/rooms/${room.code}`;
    const player = (token) => ({ 'x-challenge-participant-token': token });
    const tokens = [];
    const add = async (index) => {
      const joined = await call('POST', `${base}/join`, { name: `人${index + 1}`, boardPolicy: 'auto-best-v1' });
      assert.equal(joined.status, 201, `${index + 1}人目`);
      tokens.push(joined.json.participantToken);
      // 1人目だけ満点、2〜300人目は1点、あとは0点
      const answers = index === 0 ? [0, 0] : index < 300 ? [0, 1] : [2, 1];
      assert.equal((await call('POST', `${base}/submit`, { answers }, player(joined.json.participantToken))).status, 200);
    };
    const plain = ({ json }) => [json.participants.length, json.boardTotal, json.boardSelf];
    for (let index = 0; index < 51; index += 1) await add(index); // 前の上限（50人）をこえても入れる
    assert.deepEqual(plain(await call('GET', `${base}/ranking`)), [51, undefined, undefined]);
    for (let index = 51; index < 100; index += 1) await add(index);
    // 100人までは前と同じ形（足す項目なし）
    assert.deepEqual(plain(await call('GET', `${base}/ranking`, undefined, player(tokens[99]))), [100, undefined, undefined]);
    await add(100);
    const at101 = await call('GET', `${base}/ranking`, undefined, player(tokens[100]));
    assert.deepEqual([at101.json.participants.length, at101.json.boardTotal, at101.json.boardSelf], [CHALLENGE_BOARD_ROWS, 101, { rank: 101, name: '人101', score: 1 }]);
    for (let index = 101; index < 495; index += 1) await add(index);
    // 残り5席に20人が同時に来ても、500人を超えない
    const rush = await Promise.all(Array.from({ length: 20 }, (_, index) => call('POST', `${base}/join`, { name: `同時${index}`, boardPolicy: 'auto-best-v1' })));
    assert.equal(rush.filter(({ status }) => status === 201).length, 5);
    assert.deepEqual(rush.find(({ status }) => status === 409).json, { error: 'room-full', maxParticipants: 500 });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM challenge_participants').get().n, 500);

    const result = (await call('GET', `${base}/result`, undefined, player(tokens[400]))).json;
    assert.equal(result.board.length, 100);
    assert.deepEqual([result.board[0].name, result.board[0].score, result.boardTotal, result.maxParticipants], ['人1', 2, 495, 500]);
    assert.deepEqual(result.boardSelf, { rank: 401, name: '人401', score: 0 });
    assert.deepEqual(result.answerStats.questions[0].counts, [300, 0, 195, 0, 0]);
    // 上位100人に入っている人・鍵のない人・違う鍵には、自分の順位を付けない
    for (const headers of [player(tokens[5]), {}, player('f'.repeat(48))]) {
      const ranking = (await call('GET', `${base}/ranking`, undefined, headers)).json;
      assert.deepEqual([ranking.participants.length, ranking.boardTotal, ranking.boardSelf], [100, 495, undefined]);
    }
    const manage = (await call('GET', `${base}/manage`, undefined, { 'x-challenge-manage-token': room.manageToken })).json;
    assert.deepEqual([manage.participants.length, manage.room.participantCount, manage.room.completedParticipants, manage.room.full, manage.board.length, manage.boardTotal], [500, 500, 495, true, 100, 495]);
    assert.doesNotMatch(JSON.stringify([result, manage]), new RegExp(tokens[400]));
  } finally {
    sqlite.close();
    unblock();
  }
});

test('部屋の番号で引く読み出しは、どれも索引を使う', () => {
  const { sqlite, db } = migratedD1();
  try {
    const source = readFileSync(new URL('../../src/db/challenge-participants.js', import.meta.url), 'utf8');
    const reads = [...source.matchAll(/prepare\(`\s*(SELECT[\s\S]+?)`\)/g)].map((match) => match[1]);
    assert.ok(reads.length >= 6);
    for (const sql of reads) {
      const plan = sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => row.detail).join(' / ');
      assert.match(plan, /SEARCH challenge_participants USING (?:COVERING )?INDEX/, sql);
      assert.doesNotMatch(plan, /SCAN challenge_participants/, sql);
    }
    assert.ok(db);
  } finally { sqlite.close(); }
});

test('D1 がないとき（KV）は50人のまま、返す上限も50', async () => {
  const values = new Map();
  const call = client({ CHALLENGE_KV: { async get(key, options) { const value = values.get(key); return value && options?.type === 'json' ? JSON.parse(value) : value ?? null; }, async put(key, value) { values.set(key, value); } } });
  assert.equal(CHALLENGE_KV_MAX_PARTICIPANTS, 50);
  assert.equal((await call('POST', '/api/challenge/rooms', { creatorName: '人', cards, answers: [0, 0] })).json.room.maxParticipants, 50);
});

test('順位の全体の人数・自分の順位・続きを見るの文は34言語', () => {
  assert.deepEqual(Object.keys(BOARD_LIMIT_COPY).sort(), [...TARGET_LOCALES].sort());
  for (const locale of TARGET_LOCALES) {
    const shown = boardLimitCopy(locale, 'shown', { shown: 100, total: 500 });
    assert.match(shown, /100/); assert.match(shown, /500/);
    assert.match(boardLimitCopy(locale, 'more', { rest: 37 }), /37/);
    const all = shown + boardLimitCopy(locale, 'self') + boardLimitCopy(locale, 'more', { rest: 1 });
    assert.doesNotMatch(all, /[{}]|undefined/);
    if (locale !== 'ja') assert.doesNotMatch(all, /[ぁ-んァ-ヶ]/, locale);
  }
});
