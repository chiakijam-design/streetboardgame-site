// 2026-12-22（見直し B3・B6・③9〜③12・③14・③15）：押し直しで部屋も参加者も増えない、空の中身で 500 にしない、名前の切り方、最近作った診断の日付。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handleChallengeApi } from '../../src/challenge/api.js';
import { handleQuestionApi } from '../../src/questions/api.js';
import { downloadBlob } from '../../src/platform/imageSave.js';
import { migratedD1 } from '../helpers/golden.mjs';

const ORIGIN = 'https://www.streetboardgame.com';
const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

function database() { const made = migratedD1(); return made.db || made; }
async function post(env, path, rawBody, headers = {}) {
  const handler = path.startsWith('/api/questions') ? handleQuestionApi : handleChallengeApi;
  const response = await handler(new Request(ORIGIN + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: rawBody }), env, path);
  return { status: response.status, data: await response.json().catch(() => null) };
}
const ownCards = (stamp) => [0, 1].map((index) => ({ id: `USR${stamp}${index}`, category: 'オリジナル', title: `自作の問題${index + 1}`, choices: ['A', 'B', 'C', 'D', 'E'] }));
const quiz = (extra = {}) => JSON.stringify({ creatorName: 'てすと', cards: ownCards(1), answers: [0, 1], ...extra });

test('B3：自作入りのクイズは、番号が変わった押し直しでも同じ部屋を返し、中身が違えば別の部屋にする', async () => {
  const env = { REMOTE_DB: database() };
  const createKey = 'k'.repeat(48);
  const first = await post(env, '/api/challenge/rooms', quiz({ createKey }));
  const again = await post(env, '/api/challenge/rooms', quiz({ createKey, cards: ownCards(2) }));
  assert.equal(first.status, 201);
  assert.equal(again.data.code, first.data.code);
  assert.equal(again.data.manageToken, first.data.manageToken);
  const other = await post(env, '/api/challenge/rooms', quiz({ createKey, cards: ownCards(3).map((card) => ({ ...card, title: `${card.title}・別` })) }));
  assert.notEqual(other.data.code, first.data.code);
});

test('③11：参加の返事が途切れて同じ値で押し直しても、参加者は1人のまま', async () => {
  const env = { REMOTE_DB: database() };
  const { data: room } = await post(env, '/api/challenge/rooms', quiz());
  const join = (body) => post(env, `/api/challenge/rooms/${room.code}/join`, JSON.stringify(body));
  const key = 'a1'.repeat(24);
  const [first, second] = [await join({ name: 'ひとり', joinKey: key }), await join({ name: 'ひとり', joinKey: key })];
  assert.equal(first.status, 201);
  assert.equal(second.data.participantToken, first.data.participantToken);
  const [left, right] = await Promise.all([join({ name: 'どうじ', joinKey: 'b2'.repeat(24) }), join({ name: 'どうじ', joinKey: 'b2'.repeat(24) })]);
  assert.equal(left.data.participantToken, right.data.participantToken);
  await join({ name: 'ひとり' });
  const response = await handleChallengeApi(new Request(`${ORIGIN}/api/challenge/rooms/${room.code}`), env, `/api/challenge/rooms/${room.code}`);
  assert.equal((await response.json()).room.participantCount, 3, '同じ値の2組と、値のない1人');
});

test('B6：中身が null・数字・並びの送信は 500 にならず、「重大」の記録も残らない', async (t) => {
  const critical = t.mock.method(console, 'error', () => {});
  const env = { REMOTE_DB: database() };
  const { data: room } = await post(env, '/api/challenge/rooms', quiz());
  for (const path of ['/api/challenge/rooms', `/api/challenge/rooms/${room.code}/join`, '/api/questions/submissions', '/api/questions/selections', '/api/questions/Q001/report']) {
    for (const body of ['null', '1', '[]', '"a"']) {
      const { status } = await post(env, path, body);
      assert.ok(status >= 400 && status < 500, `${path} ${body} → ${status}`);
    }
  }
  assert.equal(critical.mock.callCount(), 0, '「重大」の記録は console.error に出る（src/ops/events.js）');
});

test('③9・③10：名前は絵文字の途中で切らず、見えない文字だけの名前は参加できない', async () => {
  const env = { REMOTE_DB: database() };
  const { data: room } = await post(env, '/api/challenge/rooms', quiz());
  const join = (name) => post(env, `/api/challenge/rooms/${room.code}/join`, JSON.stringify({ name }));
  const cut = await join('12345678901😀');
  assert.equal(cut.data.participant.name, '12345678901');
  assert.equal((await join('👨‍👩‍👧‍👦ab')).status, 201);
  for (const name of ['\u200b\u200b', '\u3164', '\u2800\u2800', '\u202e', '\u00ad', '   ']) assert.equal((await join(name)).status, 400, JSON.stringify(name));
  for (const name of ['ちあき', 'محمد', 'สมชาย', '♡', '🎲']) assert.equal((await join(name)).data.participant.name, name);
});

test('③12：最近作った診断の日付は作った日のまま。ないと答えられた部屋は一覧から外す', () => {
  const storage = read('src/challenge-game/storage.js');
  const body = storage.slice(storage.indexOf('function saveManageRoom'), storage.indexOf('function saveRecentChallenge'));
  let saved = [{ code: 'NEW', token: 'n', creatorName: 'n', updatedAt: 9_000_000_000_000 }];
  const make = new Function('manageHistory', 'writeStorage', 'MANAGE_KEEP_MS', 'MANAGE_KEEP_MAX', 'MANAGE_HISTORY_KEY', `${body}; return { saveManageRoom, forgetManageRoom };`);
  const { saveManageRoom, forgetManageRoom } = make(() => saved, (_, next) => { saved = next; return true; }, 30 * 86_400_000, 100, 'k');
  saveManageRoom('OLD', 't', 'o', 8_000_000_000_000);
  assert.deepEqual(saved.map((item) => item.code), ['NEW', 'OLD']);
  assert.equal(saved[1].updatedAt, 8_000_000_000_000 - 30 * 86_400_000);
  saveManageRoom('OLD', 't', 'o');
  assert.equal(saved[1].updatedAt, 8_000_000_000_000 - 30 * 86_400_000, '期限が分からないときも今の時刻にしない');
  forgetManageRoom('OLD');
  assert.deepEqual(saved.map((item) => item.code), ['NEW']);
});

test('③14：画像の保存は、押した直後に元のデータを消さない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const revoked = [];
  const link = { click() {}, remove() {}, style: {} };
  downloadBlob(new Blob(['x']), 'a.png', {
    documentRef: { createElement: () => link, body: { appendChild() {}, removeChild() {} } },
    urlRef: { createObjectURL: () => 'blob:x', revokeObjectURL: (url) => revoked.push(url) },
  });
  t.mock.timers.tick(5_000);
  assert.deepEqual(revoked, []);
  t.mock.timers.tick(120_000);
  assert.deepEqual(revoked, ['blob:x']);
});

test('B5：問い合わせの失敗で、ブラウザの英語の文を画面に出さない', () => {
  assert.doesNotMatch(read('prototype_app.jsx'), /setErrorMessage\([^)]*\.message/);
});

test('古い iPhone（iOS 16.3 以前）で束ごと止まる「前を見る正規表現」を使わない', () => {
  for (const name of readdirSync(new URL('../../dist/', import.meta.url)).filter((file) => file.endsWith('.js'))) {
    assert.doesNotMatch(read(`dist/${name}`), /\(\?<[!=]/, name);
  }
});
