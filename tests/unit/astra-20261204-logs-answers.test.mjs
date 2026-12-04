// 2026-12-04（Astra 見直し05・17）
// 05：部屋の API のサーバーエラーと CSP 違反の報告で、部屋の番号・クエリが運用ログに残らないこと。
// 17：回答の null・空の文字などを、最初の選択肢（0）として受け付けないこと。
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleChallengeApi } from '../../src/challenge/api.js';
import { handleAdminApi } from '../../src/admin/api.js';

const ROOM = 'ABCDEFGH';
const MARK = 'SECRETMARK123';

async function captureLogs(run) {
  const lines = [];
  const original = { error: console.error, warn: console.warn, log: console.log };
  console.error = (...args) => lines.push(args.join(' '));
  console.warn = (...args) => lines.push(args.join(' '));
  console.log = (...args) => lines.push(args.join(' '));
  try { await run(); } finally { Object.assign(console, original); }
  return lines.join('\n');
}

test('05：部屋の API でサーバーエラーが起きても、運用ログに部屋の番号は入らない', async () => {
  const brokenDb = { prepare() { throw new Error('D1_ERROR: storage failure'); }, async batch() { throw new Error('D1_ERROR'); } };
  let response;
  const logs = await captureLogs(async () => {
    response = await handleChallengeApi(new Request(`https://www.streetboardgame.com/api/challenge/rooms/${ROOM}`), { REMOTE_DB: brokenDb }, `/api/challenge/rooms/${ROOM}`);
  });
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.match(body.traceId, /^[0-9a-f-]{36}$/);
  assert.ok(logs.includes('challenge-api-error'), 'エラーは記録する');
  assert.ok(logs.includes(body.traceId), '事故番号は記録する');
  assert.ok(logs.includes('/api/challenge/rooms/:room'), '固定の経路名で記録する');
  assert.equal(logs.includes(ROOM), false, '部屋の番号は記録しない');
});

test('05：CSP 違反の報告から、クエリ・部屋の番号・読み込み先の経路を落とす', async () => {
  const report = {
    'csp-report': {
      'document-uri': `https://www.streetboardgame.com/challenge?room=${ROOM}&utm_source=line#${MARK}`,
      'violated-directive': 'script-src-elem',
      'blocked-uri': `https://cdn.example.net/path/${MARK}.js?token=${MARK}`,
    },
  };
  const request = new Request('https://www.streetboardgame.com/api/security/csp-report', {
    method: 'POST', headers: { 'content-type': 'application/csp-report', 'cf-connecting-ip': '192.0.2.5' }, body: JSON.stringify(report),
  });
  let response;
  const logs = await captureLogs(async () => { response = await handleAdminApi(request, {}, '/api/security/csp-report'); });
  assert.equal(response.status, 204);
  const event = JSON.parse(logs.split('\n').find((line) => line.includes('csp-violation'))).opsEvent;
  assert.deepEqual(event.metadata, {
    documentUri: 'https://www.streetboardgame.com/challenge',
    violatedDirective: 'script-src-elem',
    blockedUri: 'https://cdn.example.net',
  }, 'ページはホストと経路、違反の種類、読み込み先はホストだけ');
  assert.equal(logs.includes(ROOM), false);
  assert.equal(logs.includes(MARK), false);
  assert.equal(logs.includes('utm_source'), false);
});

function memoryRoomDb() {
  const rooms = new Map();
  const participants = new Map();
  const db = {
    prepare(sql) {
      let args = [];
      const statement = {
        bind(...values) { args = values; return statement; },
        async first() {
          if (/FROM challenge_rooms/i.test(sql)) return rooms.get(args[0]) || null;
          if (/FROM challenge_participants/i.test(sql)) return participants.get(`${args[0]}:${args[1]}`) || null;
          return null;
        },
        async all() { return { results: [] }; },
        async run() { return { meta: { changes: 1 } }; },
      };
      return statement;
    },
    async batch(list) { return Promise.all(list.map((item) => item.run())); },
  };
  return { db, rooms };
}

test('17：部屋を作るときの答えに null・空の文字・true が混ざったら、入力エラーにする', async () => {
  const cards = Array.from({ length: 3 }, (_, index) => ({ id: `Q${index}`, title: `問${index}`, choices: ['a', 'b', 'c', 'd', 'e'] }));
  for (const bad of [null, '', true, [], ' ']) {
    const { db } = memoryRoomDb();
    const request = new Request('https://www.streetboardgame.com/api/challenge/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.9' },
      body: JSON.stringify({ creatorName: 'テスト', cards, answers: [bad, 1, 2] }),
    });
    const response = await handleChallengeApi(request, { REMOTE_DB: db }, '/api/challenge/rooms');
    assert.equal(response.status, 400, JSON.stringify(bad));
  }
});

test('17：数字の文字（昔の送り方）と数は今までどおり受け付ける', async () => {
  const cards = Array.from({ length: 3 }, (_, index) => ({ id: `Q${index}`, title: `問${index}`, choices: ['a', 'b', 'c', 'd', 'e'] }));
  for (const answers of [[0, 1, 2], ['0', '1', '4']]) {
    const { db } = memoryRoomDb();
    const request = new Request('https://www.streetboardgame.com/api/challenge/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.9' },
      body: JSON.stringify({ creatorName: 'テスト', cards, answers }),
    });
    const response = await handleChallengeApi(request, { REMOTE_DB: db }, '/api/challenge/rooms');
    assert.equal(response.status, 201, JSON.stringify(answers));
  }
});
