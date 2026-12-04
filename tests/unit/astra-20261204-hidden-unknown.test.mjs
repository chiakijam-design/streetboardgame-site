// 2026-12-04（Astra 見直し03）：新しく起動した配信処理が審査の状態をまだ一度も読めないとき、
// 取り下げたお題をパックのページに出さない・そのお題を含むクイズを作らせない（やり直しの応答を返す）こと。
import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenQuestionIds, resetHiddenQuestionCache, stripHiddenQuestions } from '../../src/questions/hidden-public.js';
import { PACK_QUESTIONS } from '../../src/generated/pack-questions.js';
import worker from '../../_worker.js';
import { handleChallengeApi } from '../../src/challenge/api.js';

const PACK_URL = 'https://www.streetboardgame.com/challenge/library/easy-first-meeting';
const target = PACK_QUESTIONS['easy-first-meeting'].ja.find((question) => question.title === 'コンビニでつい買うなら');
const failingDb = { prepare: () => ({ all: async () => { throw new Error('D1_ERROR: network connection lost'); } }) };

test('審査の状態が読めない（初回の失敗）は「0件」ではなく「分からない」（null）として返す', async () => {
  resetHiddenQuestionCache();
  assert.equal(await hiddenQuestionIds({ REMOTE_DB: failingDb }), null);
  resetHiddenQuestionCache();
  assert.deepEqual([...await hiddenQuestionIds({ REMOTE_DB: { prepare: () => ({ all: async () => ({ results: [] }) }) } })], []);
  resetHiddenQuestionCache();
  assert.deepEqual([...await hiddenQuestionIds({})], [], 'D1 のない手元の試験では隠すものはない');
  resetHiddenQuestionCache();
});

test('読めないあいだのパックのページは、見出し・解説を出してお題の行だけ外す', async () => {
  assert.ok(target?.id);
  resetHiddenQuestionCache();
  const response = await worker.fetch(new Request(PACK_URL), { REMOTE_DB: failingDb });
  const html = await response.text();
  resetHiddenQuestionCache();
  assert.equal(response.status, 200);
  assert.doesNotMatch(html, /コンビニでつい買うなら/);
  assert.doesNotMatch(html, /<li data-qid=/);
  assert.match(html, /<h1/);
  assert.match(html, /data-testid="pack-short-note"/);
});

test('一度読めたあとは、失敗しても最後に読めた一覧を使う', async () => {
  resetHiddenQuestionCache();
  const now = Date.now();
  await hiddenQuestionIds({ REMOTE_DB: { prepare: () => ({ all: async () => ({ results: [{ question_id: target.id }] }) }) } }, now);
  const ids = await hiddenQuestionIds({ REMOTE_DB: failingDb }, now + 120_000);
  resetHiddenQuestionCache();
  assert.deepEqual([...ids], [target.id]);
});

test('stripHiddenQuestions(null) はお題の行を全部外し、空の Set なら何も変えない', () => {
  const html = '<ol><li data-qid="Q1">一</li><li data-qid="Q2">二</li></ol><p>解説</p>';
  assert.equal(stripHiddenQuestions(html, null), '<ol></ol><p>解説</p>');
  assert.equal(stripHiddenQuestions(html, new Set()), html);
});

test('読めないあいだは部屋を作らず、やり直してもらう応答（503）を返す', async () => {
  resetHiddenQuestionCache();
  const cards = Array.from({ length: 10 }, (_, index) => ({ id: `Q${index}`, sourceId: `Q${index}`, title: `問${index}`, choices: ['a', 'b', 'c', 'd', 'e'] }));
  cards[0] = { ...cards[0], id: target.id, sourceId: target.id };
  const request = new Request('https://www.streetboardgame.com/api/challenge/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.1' },
    body: JSON.stringify({ creatorName: 'テスト', cards, answers: Array(10).fill(0) }),
  });
  const writes = [];
  const db = {
    prepare(sql) {
      const statement = {
        bind() { return statement; },
        async all() { if (/question_catalog/.test(sql)) throw new Error('D1_ERROR: network connection lost'); return { results: [] }; },
        async first() { return null; },
        async run() { if (/INSERT INTO challenge_rooms/i.test(sql)) writes.push(sql); return { meta: { changes: 1 } }; },
      };
      return statement;
    },
    async batch(list) { return Promise.all(list.map((item) => item.run())); },
  };
  const response = await handleChallengeApi(request, { REMOTE_DB: db }, '/api/challenge/rooms');
  resetHiddenQuestionCache();
  assert.equal(response.status, 503);
  assert.equal(writes.length, 0, '部屋は作らない');
});
