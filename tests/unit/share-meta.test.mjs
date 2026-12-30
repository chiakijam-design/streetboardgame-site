import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRoomShareMeta, personalizeRoomPage, readRoomShareInfo, roomCodeFromUrl } from '../../src/challenge/share-meta.js';

const HTML = `<html><head><title>通常版｜わたし理解度診断</title>
<meta property="og:title" content="わたし理解度診断">
<meta property="og:description" content="汎用">
<meta name="twitter:title" content="わたし理解度診断">
<meta name="twitter:description" content="汎用">
</head><body></body></html>`;

function kvWith(rooms) {
  return { async get(key) { return rooms[key] ?? null; } };
}

function d1With(row) {
  return { prepare() { return { bind() { return { async first() { return row; } }; } }; } };
}

const future = Date.now() + 86400000;

test('room code must be 8 characters from the room alphabet', () => {
  assert.equal(roomCodeFromUrl(new URL('https://x/challenge?room=abcdefgh')), 'ABCDEFGH');
  assert.equal(roomCodeFromUrl(new URL('https://x/challenge?room=ABC')), '');
  assert.equal(roomCodeFromUrl(new URL('https://x/challenge?room=ABCDEFG1')), '');
});

test('Japanese preview names the creator and the question count', async () => {
  const env = { REMOTE_DB: d1With({ creator_name: 'たろう', card_count: 10, expires_at: future }) };
  const { html, personalized } = await personalizeRoomPage(HTML, env, new URL('https://x/challenge?room=ABCDEFGH'), 'ja');
  assert.equal(personalized, true);
  assert.match(html, /<title>たろうさんからの挑戦｜/);
  assert.match(html, /og:title" content="たろうさんからの挑戦｜/);
  assert.match(html, /og:description" content="たろうさんのこと、どれだけ分かってる？10問の答えを当てよう。/);
  assert.match(html, /twitter:title" content="たろうさんからの挑戦｜/);
  assert.match(html, /twitter:description" content="たろうさんのこと/);
});

test('expired or missing rooms keep the generic preview', async () => {
  const expired = { REMOTE_DB: d1With({ creator_name: 'たろう', card_count: 10, expires_at: Date.now() - 1 }) };
  const url = new URL('https://x/challenge?room=ABCDEFGH');
  assert.deepEqual(await personalizeRoomPage(HTML, expired, url, 'ja'), { html: HTML, personalized: false });
  const missing = { REMOTE_DB: d1With(null) };
  assert.deepEqual(await personalizeRoomPage(HTML, missing, url, 'ja'), { html: HTML, personalized: false });
  const broken = { REMOTE_DB: { prepare() { throw new Error('db down'); } } };
  assert.deepEqual(await personalizeRoomPage(HTML, broken, url, 'ja'), { html: HTML, personalized: false });
});

test('display names are escaped in every tag', () => {
  const html = applyRoomShareMeta(HTML, 'ja', { name: '<b>"x"&y', count: 3 });
  assert.doesNotMatch(html, /<b>"x"/);
  assert.match(html, /&lt;b&gt;&quot;x&quot;&amp;yさんからの挑戦/);
});

test('Portuguese, Spanish and French invitation previews use localized copy', async () => {
  const env = { CHALLENGE_KV: kvWith({ 'challenge:ABCDEFGH': { creatorName: 'Ana', cards: [1], expiresAt: future } }) };
  const url = new URL('https://x/pt/challenge?room=ABCDEFGH');
  assert.match((await personalizeRoomPage(HTML, env, url, 'pt')).html, /Desafio de Ana .*1 pergunta\b|Desafio de Ana/);
  assert.match(applyRoomShareMeta(HTML, 'pt', { name: 'Ana', count: 1 }), /respostas de 1 pergunta\./);
  assert.match(applyRoomShareMeta(HTML, 'es', { name: 'Ana', count: 10 }), /El reto de Ana/);
  assert.match(applyRoomShareMeta(HTML, 'fr', { name: 'Ana', count: 10 }), /Ana propose un quiz/);
});

test('control characters are stripped and names capped at 12 characters', async () => {
  const env = { REMOTE_DB: d1With({ creator_name: 'abc\u0007defghijklmnopq', card_count: 2, expires_at: future }) };
  const info = await readRoomShareInfo(env, 'ABCDEFGH');
  assert.equal(info.name, 'abcdefghijkl');
  assert.equal(info.count, 2);
});

test('abusive names, contact details and links never reach link previews', async () => {
  const { isUnsafeShareName, roomShareCopy } = await import('../../src/challenge/share-meta.js');
  for (const name of ['死ね', 'ブス', '@abc_def', '090-1234-5678', 'Fuck you', 'a.com',
    // 2026-12-31：ふつうの名前を通すようにしたあとも、悪い言葉は今までどおり止める
    'AV', 'ＡＶ', 'av', 'JAV', 'AV女優', 'AV男優', 'AV動画', '元AV女優', 'AV好き', 'kill', 'Kill you', 'killyou', 'killer', 'iwillkill', 'roadkill',
    'sex', 'SEX', 'sexy', 'sexygirl', 'unisex sex', 'shit', 'Shitty', 'shithead', 'shitass', 'bullshit', 'nazi', 'nazis', 'neonazi', 'porn', 'pornhub', 'freeporn', 'Killian kill', 'Essex sex', 'Yamashita shit']) {
    assert.equal(isUnsafeShareName(name), true, name);
    const copy = roomShareCopy('ja', { name, count: 10 });
    assert.ok(!copy.title.includes(name) && !copy.description.includes(name), name);
    assert.match(copy.title, /^友だちからの挑戦/);
  }
  for (const name of ['たろう', 'Ken', 'Diego', 'さくら',
    // 2026-12-31：悪い言葉がたまたま中に入っているだけの名前
    'David', 'Dave', 'Ava', 'Eva', 'Javier', 'Gustavo', 'Davi', 'Travis', 'Xavier', 'Kavya', 'Xavière', 'Gavin', 'Savannah', 'Olavo', 'Slava', 'Avó',
    'Killian', 'Killian_07', 'Killeen', 'McKillop', 'Skillman', 'Essex', 'Sussex', 'Sexton', 'Yamashita', 'Kinoshita', 'Yoshito', 'Shitara', 'Nazir', 'Nazim', 'Siriporn', 'Pornchai', 'ゆうき', 'Emma', 'Tom']) assert.equal(isUnsafeShareName(name), false, name);
  assert.match(roomShareCopy('en', { name: 'ブス', count: 1 }).description, /1 question\./);
});
