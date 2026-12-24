// 招待リンクの名前入りのカードの絵（2026-12-24・改善案5）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { inviteCardName, inviteCardText, renderInviteCard } from '../../src/challenge/invite-card.js';
import { inviteCardResponse } from '../../src/worker/invite-card-route.js';
import { personalizeRoomPage } from '../../src/challenge/share-meta.js';

const root = new URL('../../', import.meta.url);
const future = Date.now() + 86400000;
const rooms = {
  ABCDEFGH: { creatorName: 'みさき', cards: Array(10).fill(1), expiresAt: future },
  BBCDEFGH: { creatorName: 'けんた', cards: Array(3).fill(1), expiresAt: future },
  CBCDEFGH: { creatorName: '死ね', cards: [1], expiresAt: future },
  DBCDEFGH: { creatorName: 'たろう', cards: [1], expiresAt: Date.now() - 1 },
  EBCDEFGH: { creatorName: '😀🎉', cards: [1], expiresAt: future },
};
let reads = 0;
const env = {
  CHALLENGE_KV: { async get(key) { reads += 1; return rooms[key.replace('challenge:', '')] ?? null; } },
  ASSETS: { async fetch(request) { return new Response(await readFile(new URL('.' + new URL(request.url).pathname, root))); } },
};
const card = (path, method = 'GET') => {
  const request = new Request(`https://www.streetboardgame.com${path}`, { method });
  const url = new URL(request.url);
  return inviteCardResponse(request, env, url, url.pathname);
};
// PNG として正しく開けて、大きさと中身の長さが合うか
function openPng(bytes) {
  const buffer = Buffer.from(bytes);
  assert.equal(buffer.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([buffer.readUInt32BE(16), buffer.readUInt32BE(20)], [1200, 630]);
  const data = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at);
    if (buffer.subarray(at + 4, at + 8).toString() === 'IDAT') data.push(buffer.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const pixels = inflateSync(Buffer.concat(data)); // 確かめの数（adler32）が違えばここで止まる
  assert.equal(pixels.length, 630 * 601);
  return pixels;
}

test('名前：長い名前・漢字・英字は描け、絵文字だけは外し、形のない文字や記号だけの名前は共通の絵にする', () => {
  assert.equal(inviteCardText('みさき'), 'みさき');
  assert.equal(inviteCardText('髙橋😀さくら'), '髙橋さくら');
  assert.equal(inviteCardText('Ken & Ami'), 'Ken & Ami');
  assert.equal(inviteCardText('😀🎉👨‍👩‍👧'), null);
  assert.equal(inviteCardText('สวัสดี'), null);
  assert.equal(inviteCardText('！！'), null);
  assert.equal(inviteCardText(''), null);
});

test('悪い言葉・連絡先らしい名前と、問題の数がおかしいクイズは共通の絵にする', () => {
  for (const name of ['死ね', 'ブス', '@abc_def', '090-1234-5678', 'a.com']) assert.equal(inviteCardName({ name, count: 10 }), null, name);
  for (const count of [0, 11, 1.5]) assert.equal(inviteCardName({ name: 'みさき', count }), null);
  assert.equal(inviteCardName({ name: 'みさき', count: 1 }), 'みさき');
});

test('いちばん長い12文字の名前でも、正しい PNG になって収まる', async () => {
  const readPart = async (file) => new Response(await readFile(new URL(`assets/invite-card/${file}`, root)));
  for (const name of ['ＷＷＷＷＷＷＷＷＷＷＷＷ', '鬱鬱鬱鬱鬱鬱鬱鬱鬱鬱鬱鬱', 'ああああああああああああ', 'i']) {
    const image = await renderInviteCard(readPart, inviteCardText(name), 10);
    assert.ok(image, name);
    openPng(await image.arrayBuffer());
  }
});

test('絵は番号のクイズの人の名前だけで描く。別の番号なら別の絵で、住所の後ろに名前を足しても変わらない', async () => {
  const first = await card('/challenge-card/ABCDEFGH.png');
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'image/png');
  assert.match(first.headers.get('x-robots-tag'), /noindex/);
  const a = openPng(await first.arrayBuffer());
  assert.notDeepEqual(a, openPng(await (await card('/challenge-card/BBCDEFGH.png')).arrayBuffer()));
  assert.deepEqual(a, openPng(await (await card('/challenge-card/ABCDEFGH.png?name=other')).arrayBuffer()));
  assert.equal(await (await card('/challenge-card/ABCDEFGH.png', 'HEAD')).text(), '');
});

test('悪い名前・期限切れ・絵文字だけ・ないクイズは共通の絵へ送り、番号の形でない住所は調べない', async () => {
  for (const code of ['CBCDEFGH', 'DBCDEFGH', 'EBCDEFGH', 'ZZZZZZZZ']) {
    const response = await card(`/challenge-card/${code}.png`);
    assert.equal(response.status, 302, code);
    assert.match(response.headers.get('location'), /\/assets\/ogp-challenge-v4\.jpg/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const before = reads;
  for (const path of ['/challenge-card/abc.png', '/challenge-card/ABCDEFG1.png', '/challenge-card/ABCDEFGH', '/challenge']) assert.equal(await card(path), undefined);
  assert.equal((await card('/challenge-card/ABCDEFGH.png', 'POST')).status, 405);
  assert.equal(reads, before);
});

test('招待のページ：日本語だけ絵の札を番号の絵に替え、ほかの言語・悪い名前は共通の絵のまま', async () => {
  const html = await readFile(new URL('challenge.html', root), 'utf8');
  const page = async (code, locale) => (await personalizeRoomPage(html, env, new URL(`https://www.streetboardgame.com/challenge?room=${code}`), locale)).html;
  const ja = await page('ABCDEFGH', 'ja');
  assert.equal(ja.match(/https:\/\/www\.streetboardgame\.com\/challenge-card\/ABCDEFGH\.png/g).length, 3);
  assert.match(ja, /og:image:type" content="image\/png"/);
  assert.match(ja, /og:image:alt" content="みさきさんからの挑戦/);
  const imageTags = ja.split('\n').filter((line) => /(?:og:image|twitter:image)/.test(line) && line.includes('<meta'));
  assert.ok(imageTags.length >= 8 && !imageTags.some((line) => line.includes('ogp-challenge-v4')), imageTags.join('\n'));
  assert.doesNotMatch(await page('ABCDEFGH', 'en'), /\/challenge-card\//);
  assert.doesNotMatch(await page('CBCDEFGH', 'ja'), /\/challenge-card\//);
});
