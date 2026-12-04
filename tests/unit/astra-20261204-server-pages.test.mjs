// 2026-12-04（Astra 見直し04・08・09）
// 04：お題の表の準備が途中の段で一度失敗しても、次の呼び出しでやり直せること。
// 08：日本語の説明・法務ページの「/」つき・「.html」つきの住所から正しい住所へ移るとき、クエリを引き継ぐこと。
// 09：日本語の読みもの（/guide/）でも、審査で非公開にしたお題の行を外し、記事ならではの助言は残すこと。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureQuestionSchema } from '../../src/db/question-schema.js';
import { resetHiddenQuestionCache } from '../../src/questions/hidden-public.js';
import worker from '../../_worker.js';

function schemaDb({ failPragmaTimes = 0, failAlterTimes = 0 } = {}) {
  const calls = { batch: 0, pragma: 0, alter: 0 };
  const db = {
    async batch() { calls.batch += 1; return []; },
    prepare(sql) {
      return {
        async all() {
          calls.pragma += 1;
          if (calls.pragma <= failPragmaTimes) throw new Error('D1_ERROR: temporary');
          return { results: [{ name: 'question_id' }] };
        },
        async run() {
          calls.alter += 1;
          if (calls.alter <= failAlterTimes) throw new Error('D1_ERROR: temporary');
          return { meta: { changes: 0 } };
        },
      };
    },
  };
  return { db, calls };
}

test('04：列の確かめが一度だけ失敗しても、次の呼び出しでやり直して成功する', async () => {
  const { db, calls } = schemaDb({ failPragmaTimes: 1 });
  await assert.rejects(ensureQuestionSchema(db));
  await ensureQuestionSchema(db);
  assert.equal(calls.pragma, 2);
  await ensureQuestionSchema(db);
  assert.equal(calls.pragma, 2, '成功したあとは使い回す');
});

test('04：列の追加が一度だけ失敗しても、次の呼び出しでやり直して成功する', async () => {
  const { db, calls } = schemaDb({ failAlterTimes: 1 });
  await assert.rejects(ensureQuestionSchema(db));
  await ensureQuestionSchema(db);
  assert.equal(calls.pragma, 2);
  assert.equal(calls.alter, 1 + 3);
});

const assets = {
  async fetch(request) {
    const url = new URL(request.url);
    const file = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, '');
    try {
      const body = readFileSync(new URL(`../../${file}${file.endsWith('.html') ? '' : '.html'}`, import.meta.url));
      return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    } catch {
      try {
        const body = readFileSync(new URL(`../../${file}`, import.meta.url));
        return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      } catch { return new Response('Not found', { status: 404 }); }
    }
  },
};

for (const [from, to] of [
  ['/privacy/?analytics=exclude', '/privacy?analytics=exclude'],
  ['/privacy.html?analytics=exclude', '/privacy?analytics=exclude'],
  ['/terms/?analytics=exclude', '/terms?analytics=exclude'],
  ['/about/?to=contact', '/about?to=contact'],
  ['/challenge-guide/?analytics=exclude', '/challenge-guide?analytics=exclude'],
]) {
  test(`08：${from} は ${to} へ移る（クエリを引き継ぐ）`, async () => {
    const response = await worker.fetch(new Request(`https://www.streetboardgame.com${from}`), { ASSETS: assets });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), `https://www.streetboardgame.com${to}`);
  });
}

test('09：初対面の記事で、非公開にしたお題（コンビニ＝Q001）の行だけが消え、助言は残る', async () => {
  resetHiddenQuestionCache();
  const env = { ASSETS: assets, REMOTE_DB: { prepare: () => ({ all: async () => ({ results: [{ question_id: 'Q001' }] }) }) } };
  const response = await worker.fetch(new Request('https://www.streetboardgame.com/guide/first-meeting-questions'), env);
  const html = await response.text();
  resetHiddenQuestionCache();
  assert.equal(response.status, 200);
  assert.doesNotMatch(html, /data-qid="Q001"/);
  assert.doesNotMatch(html, /（おにぎり／スイーツ／ホットスナック／カフェラテ／グミ）/);
  assert.match(html, /data-qid="Q215"/, 'ほかのお題は残る');
  assert.match(html, /初対面の質問で大切な3つの条件/, '記事の助言は残る');
});

test('09：日本語の記事で実在のお題を引用する行には、お題の番号の印がある', () => {
  const html = readFileSync(new URL('../../guide/first-meeting-questions.html', import.meta.url), 'utf8');
  for (const id of ['Q001', 'Q215', 'Q428', 'Q045', 'Q426', 'Q418']) assert.match(html, new RegExp(`<li data-qid="${id}">`));
});
