// 2026-12-05（本人「わたちゃんのちっちゃいこと4つとも全部直しちゃって」）：
// 1. 説明ページ（About・遊び方・製品版）の HEAD は本文を付けない（ほかの段と同じ）
// 2. クイズとお題の API の応答に、検索に出さない印（x-robots-tag）を付ける
// 3. ない言語のパックの住所は、文字だけの Not Found でなく、ほかの 404 と同じ案内ページ
// 4. お問い合わせの API は、公開を終えたみんなのWeb診断（webpersonalitytest.com）から受け付けない
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../_worker.js';
import { diskAssets, migratedD1, blockNetwork } from '../helpers/golden.mjs';
import { CONTACT_SITES, contactSiteForOrigin, handleContactApi } from '../../src/contact/api.js';

const ORIGIN = 'https://www.streetboardgame.com';

async function withWorker(run) {
  const unblock = blockNetwork();
  const { sqlite, db } = migratedD1();
  try {
    await run({ ASSETS: diskAssets(), REMOTE_DB: db });
  } finally {
    sqlite.close();
    unblock();
  }
}

test('1：説明ページの HEAD は本文なしで、GET と同じ状態と見出し', async () => {
  await withWorker(async (env) => {
    for (const page of ['/about', '/challenge-guide', '/product']) {
      const head = await worker.fetch(new Request(ORIGIN + page, { method: 'HEAD' }), env);
      const get = await worker.fetch(new Request(ORIGIN + page), env);
      assert.equal(head.status, 200, page);
      assert.equal(head.body, null, `${page} の HEAD に本文がある`);
      assert.equal(head.headers.get('content-type'), get.headers.get('content-type'));
      assert.equal(head.headers.get('cache-control'), get.headers.get('cache-control'));
      assert.match(await get.text(), /<h1/i, `${page} の GET の本文は今まで通り`);
    }
  });
});

test('2：クイズとお題の API の応答は検索に出さない（印のある応答は変えない）', async () => {
  await withWorker(async (env) => {
    for (const [method, url] of [
      ['GET', '/api/challenge/library'],
      ['GET', '/api/challenge/rooms/ZZZZZZZZ'],
      ['GET', '/api/challenge/no-such'],
      ['OPTIONS', '/api/challenge/rooms'],
      ['GET', '/api/questions/catalog'],
      ['GET', '/api/questions/no-such'],
      ['GET', '/api/questions/admin/overview'],
    ]) {
      const response = await worker.fetch(new Request(ORIGIN + url, { method }), env);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive', `${method} ${url}`);
    }
    const catalog = await worker.fetch(new Request(ORIGIN + '/api/questions/catalog'), env);
    assert.equal(catalog.status, 200);
    assert.match(catalog.headers.get('content-type') || '', /json/);
    assert.ok(Array.isArray((await catalog.json()).questions ?? []));
  });
});

test('3：ない言語のパックの住所は、ほかの 404 と同じ案内ページ', async () => {
  await withWorker(async (env) => {
    const reference = await worker.fetch(new Request(ORIGIN + '/no-such-page'), env);
    const referenceHtml = await reference.text();
    for (const url of ['/xx/challenge/library/easy-first-meeting', '/zz/challenge/library/values-future']) {
      const response = await worker.fetch(new Request(ORIGIN + url), env);
      assert.equal(response.status, 404, url);
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      assert.equal(response.headers.get('x-robots-tag'), reference.headers.get('x-robots-tag'));
      const html = await response.text();
      assert.notEqual(html, 'Not Found');
      assert.equal(html, referenceHtml, `${url} が案内ページになっていない`);
      const head = await worker.fetch(new Request(ORIGIN + url, { method: 'HEAD' }), env);
      assert.equal(head.status, 404);
      assert.equal(head.body, null);
    }
  });
});

test('4：お問い合わせは公開を終えたみんなのWeb診断から受け付けない（このサイトからは今まで通り）', async () => {
  assert.deepEqual(Object.keys(CONTACT_SITES), ['wata']);
  for (const origin of ['https://webpersonalitytest.com', 'https://www.webpersonalitytest.com']) {
    assert.equal(contactSiteForOrigin(origin, ORIGIN), null);
    const preflight = await handleContactApi(new Request(`${ORIGIN}/api/contact`, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } }), {});
    assert.equal(preflight.status, 403, origin);
    assert.equal(preflight.headers.get('access-control-allow-origin'), null);
    const post = await handleContactApi(new Request(`${ORIGIN}/api/contact`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' }), {});
    assert.equal(post.status, 403, origin);
  }
  assert.equal(contactSiteForOrigin(ORIGIN, ORIGIN)?.key, 'wata');
});
