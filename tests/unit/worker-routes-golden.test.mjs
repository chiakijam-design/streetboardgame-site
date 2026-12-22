// 2026-12-04（作り直しの安全網 P0-W）：_worker.js の道ごとの今の応答を golden に固める。
// W1（_worker.js の振り分けを役目ごとのファイルに分ける）で、どの道も「状態コード・転送先・見出し・本文」が
// 1文字も変わらないことを確かめるためのもの。golden は tests/golden/worker-routes.json。
// - 本文は、乱数の nonce と、組み立てのたびに変わるファイル名の印（dist/…-HASH.js など）を伏せてから指紋（sha256）にする。
//   HTML は題・canonical・robots・h1・lang も読める形で残す。そのまま配るだけの画像や JS は本文を見ない。
// - D1 は migrations/ を全部入れた偽物（非公開のお題・共有ページの名前の差し込みも本番と同じ道を通る）。
// - ASSETS はリポジトリのファイルを配る偽物（tests/helpers/golden.mjs）。外へは通信しない。
// 意図して応答を変えたときだけ：UPDATE_GOLDEN=1 node --test tests/unit/worker-routes-golden.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import worker from '../../_worker.js';
import { ROOT, compareGolden, diskAssets, migratedD1, sha256, blockNetwork, fixedClock } from '../helpers/golden.mjs';

const ORIGIN = 'https://www.streetboardgame.com';
const ROOM = 'ABCDEFGH';
// 時刻を止める（日付で変わる中身があっても golden が日によって揺れないように）。2026-12-05 00:00 JST。
const BASE = Date.UTC(2026, 11, 4, 15, 0, 0);

function productionVars() {
  const text = readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8').split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n');
  return JSON.parse(text).vars || {};
}

const firstFile = (dir, pattern) => readdirSync(path.join(ROOT, dir)).find((name) => pattern.test(name));
const DIST_JS = firstFile('dist', /^challenge_game-[A-Za-z0-9]{8}\.js$/);
const DIST_CSS = firstFile('dist', /^[a-z0-9-]+-[a-f0-9]{12}\.css$/);
const LOCALE_JS = firstFile('locale-assets', /^en-[a-f0-9]{12}\.js$/);

const sitemapPaths = [...readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1].slice(ORIGIN.length) || '/');

// [方法, 住所, { country, host }]。住所が「/」で始まるものは www の https。
const EXTRA = [
  // 正しいホストと https へ
  ['GET', 'http://streetboardgame.com/challenge?room=ABCDEFGH'],
  ['GET', 'http://www.streetboardgame.com/'],
  ['GET', 'https://streetboardgame.com/about'],
  // 壊れた % の住所
  ['GET', '/%E0%A4%A'],
  ['HEAD', '/%E0%A4%A'],
  // 終わったもの（410）
  ['GET', '/pricing'], ['GET', '/pricing/'], ['GET', '/en/pricing'], ['GET', '/refund-policy'], ['GET', '/refund-policy.html'],
  ['GET', '/creator-terms'], ['GET', '/live-challenge'], ['GET', '/live-challenge?room=ABCDEFGH'], ['GET', '/live'],
  ['GET', '/live-ops'], ['GET', '/api/live/rooms'], ['HEAD', '/pricing'],
  // 昔のゲーム（404）
  ['GET', '/love'], ['GET', '/friends'], ['GET', '/family'], ['GET', '/boardgame'], ['GET', '/remote'], ['GET', '/remote-boardgame'], ['GET', '/live-guide'],
  // 組み立ての中間ファイルは直接見せない
  ['GET', '/locale-pages/en/index.html'],
  // 10問パックのページ
  ['GET', '/challenge/library/easy-first-meeting/'],
  ['GET', '/ja/challenge/library/easy-first-meeting'],
  ['GET', '/fr/challenge/library/easy-first-meeting'],
  ['GET', '/xx/challenge/library/easy-first-meeting'],
  ['GET', '/challenge/library/no-such-pack'],
  ['HEAD', '/challenge/library/easy-first-meeting'],
  // 英・西・葡の読みもの
  ['GET', '/en/guide'], ['GET', '/en/guide/how-well-do-you-know-me-questions/'], ['GET', '/en/guide/no-such-article'], ['HEAD', '/es/guide/'],
  // 改定前の規約
  ['GET', '/legal-history/2026-10-23-legal.html'], ['GET', '/legal-history/2026-10-23-creator-terms.html'], ['GET', '/legal-history/no-such.html'],
  // 運営の画面は workers.dev では見せない
  ['GET', 'https://streetboardgame.example.workers.dev/question-ops'],
  ['GET', 'https://streetboardgame.example.workers.dev/api/questions/admin/overview'],
  ['GET', 'https://streetboardgame.example.workers.dev/challenge'],
  // .html の住所は正しい住所へ
  ['GET', '/index.html'], ['GET', '/en/index.html'], ['GET', '/en/terms.html'], ['GET', '/en/privacy.html'], ['GET', '/challenge.html?room=ABCDEFGH'],
  ['GET', '/live_challenge.html'], ['GET', '/question_ops.html'], ['GET', '/terms.html'], ['GET', '/privacy.html'], ['GET', '/legal.html'],
  ['GET', '/content-guidelines.html'], ['GET', '/minor-policy.html'], ['GET', '/404.html'],
  // 言語のトップの「/」
  ['GET', '/en'], ['GET', '/en?ref=x'], ['GET', '/es'], ['GET', '/ko'], ['GET', '/zh-Hans'], ['GET', '/ja'], ['GET', '/ja/'], ['GET', '/xx'],
  // API の入口（中身は challenge-api-golden・questions-api-golden で固める）
  ['GET', '/api/questions/admin/session'], ['GET', '/api/security/csp-report'], ['GET', '/api/remote/rooms'], ['GET', '/api/challenge/no-such'],
  ['GET', '/api/challenge/rooms/ABCDEFGH'], ['GET', '/api/challenge/rooms/ZZZZZZZZ'], ['GET', '/api/contact'], ['GET', '/api/questions/no-such'],
  ['GET', '/api/questions/admin/overview'], ['GET', '/api/no-such'],
  // 前もって作った言語のページ
  ['GET', '/en/challenge/'], ['GET', '/en/challenge?room=ABCDEFGH'], ['GET', '/en/challenge?room=ZZZZZZZZ'], ['GET', '/en/challenge/manage'],
  ['GET', '/en/challenge/ranking?room=ABCDEFGH'], ['GET', '/fr/'], ['GET', '/fr/challenge'], ['GET', '/fr/challenge/library'],
  ['GET', '/fr/challenge/ranking'], ['GET', '/ko/challenge?room=ABCDEFGH'], ['GET', '/ar/about'], ['GET', '/de/terms'], ['GET', '/de/privacy'],
  ['GET', '/es/challenge/manage'], ['HEAD', '/en/'], ['HEAD', '/fr/challenge'],
  // 言語のページのない住所
  ['GET', '/de/no-such-page'], ['GET', '/en/no-such-page'], ['GET', '/fr/guide/'], ['GET', '/zz/challenge'],
  // クイズの画面
  ['GET', '/challenge/'], ['GET', '/challenge?room=ABCDEFGH'], ['GET', '/challenge?room=ZZZZZZZZ'], ['GET', '/challenge?room=bad'],
  ['GET', '/challenge/manage'], ['GET', '/challenge/manage?room=ABCDEFGH'], ['GET', '/challenge/ranking'], ['GET', '/challenge/ranking?room=ABCDEFGH'],
  ['GET', '/challenge/library/'], ['HEAD', '/challenge'], ['HEAD', '/challenge?room=ABCDEFGH'],
  // 運営の画面
  ['GET', '/question-ops'], ['GET', '/question-ops/'], ['HEAD', '/question-ops'],
  // 規約などの「/」つき
  ['GET', '/terms/'], ['GET', '/privacy/'], ['GET', '/legal/'], ['HEAD', '/terms'],
  // 共通の説明ページ
  ['GET', '/about/'], ['GET', '/about?to=contact'], ['GET', '/product/'], ['GET', '/challenge-guide/'], ['HEAD', '/about'],
  // 昔の Wix の住所
  ['GET', '/watachan'], ['GET', '/contact'], ['GET', '/contact?x=1'],
  // 静的なファイル
  ['GET', '/llms.txt'], ['GET', '/robots.txt'], ['GET', '/sitemap.xml'], ['GET', '/ads.txt'], ['GET', '/favicon.ico'], ['GET', '/favicon.svg'],
  ['GET', '/manifest.webmanifest'], ['GET', '/accessibility.css'], ['GET', '/analytics.js'], ['GET', '/assets/locale-share-v2/ar.jpg'],
  ['GET', '/assets/ogp-challenge-v4.jpg?v=20261115-jpg'], ['GET', '/.well-known/security.txt'], ['GET', '/question_ops.js'],
  ['GET', `/dist/${DIST_JS}`], ['GET', `/dist/${DIST_CSS}`], ['GET', `/locale-assets/${LOCALE_JS}`], ['GET', '/locale-assets/en.json'],
  // ない住所
  ['GET', '/no-such-page'], ['GET', '/no-such-page/'], ['HEAD', '/no-such-page'], ['GET', '/guide/no-such-article'],
  // HEAD のトップ
  ['HEAD', '/'], ['GET', '/?screen=friendIntro'], ['GET', '/?room=ABCDEFGH'],
  // 国ごとの違い（計測の選び方・AdSense）
  ['GET', '/', { country: 'JP' }], ['GET', '/', { country: 'FR' }], ['GET', '/', { country: 'US' }],
  ['GET', '/challenge', { country: 'JP' }], ['GET', '/challenge', { country: 'DE' }], ['GET', '/en/challenge', { country: 'GB' }],
  ['GET', '/challenge/library', { country: 'JP' }],
  // サイトマップから外した英西葡の規約など（2026-12-18 本人 OK）。ページは開けるので応答は今までどおり比べる
  ...['en', 'es', 'pt'].flatMap((locale) => ['terms', 'privacy', 'legal', 'content-guidelines', 'minor-policy']
    .map((page) => ['GET', `/${locale}/${page}`])),
  // GET・HEAD 以外
  ['POST', '/'], ['POST', '/challenge'], ['OPTIONS', '/api/challenge/rooms'],
];

const ROUTES = [
  ...sitemapPaths.map((p) => ['GET', p]),
  ...EXTRA,
];

const HASHED_NAMES = [
  [/(dist\/[a-z0-9_]+(?:-ja)?-)[A-Za-z0-9]{8}(\.js)/g, '$1<hash>$2'],
  [/(dist\/[a-z0-9-]+-)[a-f0-9]{12}(\.css)/g, '$1<hash>$2'],
  [/(locale-assets\/[A-Za-z-]+-)[a-f0-9]{12}(\.js)/g, '$1<hash>$2'],
  [/(production\.min-)[a-f0-9]{12}(\.js)/g, '$1<hash>$2'],
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>'],
];
function maskText(text, nonce) {
  let out = nonce ? text.split(nonce).join('<nonce>') : text;
  for (const [pattern, replacement] of HASHED_NAMES) out = out.replace(pattern, replacement);
  return out;
}
const pick = (html, re) => { const m = html.match(re); return m ? m[1] : null; };
// 見出しの文字だけを記録用に取り出す（タグの中身は捨てる。画面に出すものではない）。
function textOnly(html) {
  if (html == null) return null;
  const text = html.split('<').map((part, index) => (index === 0 ? part : part.slice(part.indexOf('>') + 1))).join('');
  return text.replace(/\s+/g, ' ').trim().slice(0, 120);
}

async function describe(response, cspTable) {
  const csp = response.headers.get('content-security-policy') || '';
  const nonce = pick(csp, /'nonce-([^']+)'/);
  const headers = {};
  for (const [name, value] of [...response.headers.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    let masked = maskText(value, nonce);
    if (name === 'content-security-policy') {
      const id = sha256(masked).slice(0, 12);
      cspTable[id] = masked;
      masked = `<csp:${id}>`;
    }
    headers[name] = masked;
  }
  const record = { status: response.status, headers };
  const type = response.headers.get('content-type') || '';
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) { record.body = null; return record; }
  if (/text\/html|application\/json|text\/plain|application\/xml/i.test(type)) {
    const text = maskText(buffer.toString('utf8'), nonce);
    record.body = { length: text.length, sha256: sha256(text) };
    if (/text\/html/i.test(type)) {
      record.body.lang = pick(text, /<html\b[^>]*\blang="([^"]*)"/i);
      record.body.title = pick(text, /<title>([\s\S]*?)<\/title>/i);
      record.body.canonical = pick(text, /<link\b[^>]*rel="canonical"[^>]*href="([^"]*)"/i);
      record.body.robots = pick(text, /<meta\b[^>]*name="robots"[^>]*content="([^"]*)"/i);
      record.body.h1 = textOnly(pick(text, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i));
    } else if (/application\/json/i.test(type) && text.length < 2000) {
      record.body.json = JSON.parse(text);
    } else if (text.length < 400) {
      record.body.text = text;
    }
  } else {
    // そのまま配るファイル（画像・JS・CSS）は、組み立てで中身が変わるので大きさも見ない。
    record.body = 'passthrough';
  }
  return record;
}

function requestFor([method, address, options = {}]) {
  const url = address.startsWith('/') ? ORIGIN + address : address;
  const init = { method };
  if (method === 'POST') init.body = '';
  const request = new Request(url, init);
  if (options.country) Object.defineProperty(request, 'cf', { value: { country: options.country } });
  return request;
}

test('_worker.js の道ごとの応答が golden（tests/golden/worker-routes.json）と同じ', async () => {
  assert.ok(DIST_JS && DIST_CSS && LOCALE_JS, '組み立てたファイルが見つからない（pnpm run build）');
  const unblock = blockNetwork();
  const clock = fixedClock(BASE);
  const { sqlite, db } = migratedD1();
  try {
    // 共有ページの名前の差し込み（?room=ABCDEFGH）を通すため、期限の遠い部屋を1つ入れておく。
    sqlite.prepare(`INSERT INTO challenge_rooms (code, creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(ROOM, 'テスト太郎', JSON.stringify(Array.from({ length: 3 }, (_, i) => ({ id: `T${i}`, category: 'テスト', title: `問題${i + 1}`, choices: ['A', 'B', 'C', 'D', 'E'] }))),
      JSON.stringify([0, 1, 2]), 'x'.repeat(64), 1764892800000, 4102444800000);
    // 運営の鍵は本番と同じく「設定あり」にする（値は試し用で、本物ではない）。
    const env = {
      ...productionVars(), ASSETS: diskAssets(), REMOTE_DB: db,
      LIVE_ADMIN_TOKEN: 'golden-admin-token-which-is-longer-than-thirty-two',
      LIVE_ADMIN_TOTP_SECRET: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      LIVE_ADMIN_SESSION_SECRET: 'golden-session-secret-which-is-longer-than-thirty-two',
    };
    const cspTable = {};
    const routes = {};
    for (const route of ROUTES) {
      // 2026-12-04 本人OK：道の名前（golden のキー）の中の、組み立てのたびに変わる束のファイル名の印
      // （例 dist/challenge_game-RBH67JRN.js の RBH67JRN）だけを、本文と同じく伏せる。
      // 伏せないと、クイズの画面の束を作り直すだけ（作り直し W2・W4。働きは同じ）で golden がずれる。
      // 住所ごとの応答（状態・見出し・中身の指紋・題など）は今までどおり全部比べる。
      // 束の中身が同じかは、別に scripts/ の束を比べる確かめで1文字ずつ見る（docs/refactor/wata-split.md）。
      const key = [route[0], maskText(route[1]), route[2]?.country ? `cf=${route[2].country}` : ''].filter(Boolean).join(' ');
      assert.equal(routes[key], undefined, `同じ道が2回ある：${key}`);
      routes[key] = await describe(await worker.fetch(requestFor(route), env), cspTable);
    }
    compareGolden('worker-routes', { note: 'tests/unit/worker-routes-golden.test.mjs が作る。手で直さない', routes, csp: cspTable });
  } finally {
    clock.restore();
    sqlite.close();
    unblock();
  }
});
