// 2026-12-05（F1 の見直し）：Worker の配信の直しを確かめる（条件付きの再読み込み・元の HTML の障害・計測停止の引き継ぎ・改定前の規約の CSS）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import worker from '../../_worker.js';
import { ROOT, diskAssets } from '../helpers/golden.mjs';
import { HASHED_BUILD_ASSET_PATH } from '../../src/worker/static-assets.js';
import { LEGAL_STYLE_PATH } from '../../src/generated/build-styles.js';

const ORIGIN = 'https://www.streetboardgame.com';
const disk = diskAssets();
const fetchPage = (pathname, assets = disk, headers = {}) => worker.fetch(new Request(ORIGIN + pathname, { headers }), { ASSETS: assets });

// 条件付きの見出しが届くと 304 を返す素材の配り役（本物の Cloudflare の静的配信と同じ動き）
const conditionalAssets = {
  async fetch(input) {
    const request = input instanceof Request ? input : new Request(input);
    if (request.headers.get('if-none-match')) return new Response(null, { status: 304, headers: { etag: '"same"' } });
    return disk.fetch(request);
  },
};

test('Codex 06: 主催者用回答管理と運営の画面は、条件付きの再読み込みでも止まらず、キャッシュしない', async () => {
  for (const pathname of ['/challenge/manage', '/en/challenge/manage', '/es/challenge/manage', '/question-ops']) {
    const response = await fetchPage(pathname, conditionalAssets, { 'if-none-match': '"same"' });
    assert.equal(response.status, 200, pathname);
    assert.match(await response.text(), /<html/i, pathname);
    if (pathname !== '/question-ops') assert.equal(response.headers.get('cache-control'), 'private, no-store', pathname);
    assert.equal(response.headers.get('etag'), null, pathname);
  }
});

test('Codex 13: 説明ページの元の HTML が障害のときは、エラーの本文を 200 で返さず 503 にする', async () => {
  const failing = {
    async fetch(input) {
      const request = input instanceof Request ? input : new Request(input);
      if (new URL(request.url).pathname === '/index.html') return new Response('Service Unavailable', { status: 503, headers: { 'content-type': 'text/plain' } });
      return disk.fetch(request);
    },
  };
  for (const pathname of ['/about', '/challenge-guide', '/product']) {
    const response = await fetchPage(pathname, failing);
    assert.equal(response.status, 503, pathname);
    assert.equal(response.headers.get('retry-after'), '60');
  }
  const ok = await fetchPage('/about');
  assert.equal(ok.status, 200);
});

test('Codex 07: 古い入口から転送しても ?analytics=exclude だけは引き継ぐ（ほかのクエリは引き継がない）', async () => {
  const cases = [
    ['/contact?analytics=exclude', `${ORIGIN}/about?to=contact&analytics=exclude`],
    ['/contact/?analytics=exclude&x=1', `${ORIGIN}/about?to=contact&analytics=exclude`],
    ['/contact', `${ORIGIN}/about?to=contact`],
    ['/watachan?analytics=exclude', `${ORIGIN}/?analytics=exclude`],
    ['/fr/challenge/library/easy-first-meeting?analytics=exclude', `${ORIGIN}/fr/challenge/library?analytics=exclude`],
    ['/fr/challenge/library/easy-first-meeting', `${ORIGIN}/fr/challenge/library`],
  ];
  for (const [from, to] of cases) {
    const response = await fetchPage(from);
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get('location'), to, from);
  }
  // 静的な転送の設定（_redirects）は /contact を持たない（Worker がクエリを引き継いで転送する）
  assert.doesNotMatch(readFileSync(path.join(ROOT, '_redirects'), 'utf8'), /^\/contact\b/m);
});

test('Codex 16・Gemini 3: 改定前の規約16枚は今の法務の CSS を読み、.html なしの住所も Worker を通る', async () => {
  assert.ok(existsSync(path.join(ROOT, LEGAL_STYLE_PATH.slice(1))), LEGAL_STYLE_PATH);
  const files = ['2026-10-23-legal.html', '2026-10-23-creator-terms.html'];
  for (const file of files) {
    const html = await (await fetchPage(`/legal-history/${file}`)).text();
    assert.ok(html.includes(`href="${LEGAL_STYLE_PATH}"`), file);
    assert.match(html, /改定前の版/);
  }
  const bare = await fetchPage('/legal-history/2026-10-23-legal');
  assert.equal(bare.status, 200);
  assert.match(await bare.text(), /改定前の版/);
  const config = readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8').split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n');
  const first = JSON.parse(config).assets.run_worker_first;
  assert.ok(first.includes('/legal-history/*'));
  assert.ok(first.length <= 100, `run_worker_first ${first.length}`);
});

test('Gemini 11: QR の部品も中身の指紋つきのファイルとして1年キャッシュの決まりに入る', () => {
  assert.match('/assets/vendor/qrcode-64032022b0ce.js', HASHED_BUILD_ASSET_PATH);
  assert.doesNotMatch('/assets/vendor/qrcode.js', HASHED_BUILD_ASSET_PATH);
});
