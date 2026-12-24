// 2026-12-04（Astra 見直し10・13・15・16・18・26）クイズの画面とトップの直し。
import test from 'node:test';
import { cleanPlayerName } from '../../src/challenge/name.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { challengeGameSource } from '../helpers/challenge-game-source.mjs';
import * as packs from '../../src/challenge/packs.js';
import { trimPackQuestions } from '../../src/questions/hidden-public.js';
import { validQuizLength } from '../../src/challenge/length.js';

const game = challengeGameSource();
const fnSrc = (name) => {
  const start = game.search(new RegExp(`(?:async )?function ${name}\\(`));
  assert.ok(start >= 0, name);
  const rest = game.slice(start);
  const next = rest.slice(1).search(/\n(?:async )?function /);
  return next < 0 ? rest : rest.slice(0, next + 1);
};

// ---- 10：パックの決まりを紹介のページ・作成の画面・開始の処理で共通にする
const card = (id) => ({ id, title: `問${id}`, choices: ['a', 'b', 'c', 'd', 'e'] });
const PACK = { slug: 'p', title: 'テストのパック', questionIds: Array.from({ length: 14 }, (_, i) => `P${i}`) };

function startWith(packAvailable) {
  const all = [...Array.from({ length: packAvailable }, (_, i) => card(`P${i}`)), ...Array.from({ length: 30 }, (_, i) => card(`O${i}`))];
  let next = null;
  const ctx = {
    QUESTION_COUNT: 10, validQuizLength, cleanPlayerName, allCards: all, preferredPackSlug: 'p', preferredCardId: '', isEnglish: false,
    document: { getElementById: () => ({ value: 'なまえ' }) },
    showNameRequired: () => { throw new Error('name'); },
    state: {}, keepEarlierDraft() {}, saveCreatorDraft() {}, setState: (value) => { next = value; },
    questionPackBySlug: () => PACK,
    questionPackCards: (cards, slug, isEnglish, count) => PACK.questionIds.map((id) => cards.find((c) => c.id === id)).filter(Boolean).slice(0, count),
    packStartPlan: packs.packStartPlan, seasonalCard: () => null,
    pickChallengeCards: (pool, count) => pool.slice(0, count),
    toCreatorDraftCard: (c) => ({ ...c }),
    String, Set,
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc('startCreate'), ctx);
  ctx.startCreate();
  return next;
}

test('10：決まりは full（10問）・fill（1〜9問）・unavailable（0問・全部で10問に届かない）', () => {
  assert.equal(typeof packs.packStartPlan, 'function');
  assert.equal(packs.packStartPlan(10, 200), 'full');
  assert.equal(packs.packStartPlan(9, 200), 'fill');
  assert.equal(packs.packStartPlan(1, 200), 'fill');
  assert.equal(packs.packStartPlan(0, 200), 'unavailable');
  assert.equal(packs.packStartPlan(5, 9), 'unavailable');
});

for (const [available, expected] of [[0, 'unavailable'], [1, 'fill'], [9, 'fill'], [10, 'full']]) {
  test(`10：パックの公開中のお題が${available}問のとき、開始の処理・作成の画面・紹介のページがそろう（${expected}）`, () => {
    const started = startWith(available);
    if (expected === 'unavailable') assert.equal(started.error, 'questions-unavailable');
    else {
      assert.equal(started.cards.length, 10);
      assert.equal(started.cards.filter((c) => c.id.startsWith('P')).length, Math.min(available, 10));
    }
    const view = fnSrc('createStartView');
    assert.match(view, /packStartPlan\(preferredPackQuestions\.length, allCards\.length, QUESTION_COUNT\)/);
    const message = { full: 'このパックの10問を順番に使います。', fill: 'ほかのお題を足して10問にします。', unavailable: 'このパックは利用できません。' }[expected];
    assert.ok(view.includes(message), message);
    const items = Array.from({ length: Math.min(available, 10) }, (_, i) => `<li>q${i}</li>`).join('');
    const page = trimPackQuestions(`<html lang="ja"><body data-pack-page="p"><ol class="wata-guide__questions">${items}</ol></body></html>`);
    if (expected === 'full') assert.doesNotMatch(page, /pack-short-note/);
    if (expected === 'fill') assert.match(page, /ほかのお題を足して10問にそろえます/);
    if (expected === 'unavailable') assert.match(page, /このパックからはクイズを作れません/);
  });
}

test('10：作成の画面の新しい文には、34言語の訳がある', () => {
  const corpus = JSON.parse(readFileSync(new URL('../../data/translation-corpus.json', import.meta.url), 'utf8'));
  const ja = 'このパックの一部のお題は見直し中のため、ほかのお題を足して10問にします。問題・選択肢はあとから編集できます。';
  const en = corpus.aliases[ja];
  assert.ok(en, '日本語→英語の言いかえ');
  const entry = corpus.entries.find((item) => item.source === en);
  assert.ok(entry);
  for (const file of ['ar', 'de', 'en', 'es', 'fr', 'ko', 'pt', 'th', 'zh-Hans', 'zh-Hant']) {
    const catalog = JSON.parse(readFileSync(new URL(`../../src/i18n/catalogs/${file}.json`, import.meta.url), 'utf8'));
    assert.ok(catalog.messages[entry.id], file);
  }
  assert.ok(readFileSync(new URL('../../src/i18n/legacy-ui-text.js', import.meta.url), 'utf8').includes(ja));
});

// ---- 15：部屋の QR を作れないときに、サイト共通の QR で代用しない
test('15：結果画像の QR は部屋専用だけ。作れないときは共通の QR に替えず、失敗にする', () => {
  const fn = fnSrc('createChallengeResultCanvas');
  const roomQr = fn.slice(fn.indexOf('const roomQr'), fn.indexOf('const [girlImage'));
  assert.equal((roomQr.match(/RESULT_QR_IMAGE_SRC/g) || []).length, 1, '部屋の番号がないときだけ共通の QR');
  assert.doesNotMatch(roomQr, /catch\s*\{\s*return loadResultImage\(RESULT_QR_IMAGE_SRC\)/);
  assert.match(fnSrc('prepareResultImage'), /resultImageError: '結果画像を作成できませんでした。ページを再読み込みしてください。'/);
});

test('15：QR の台本が一度だけ失敗すると、結果画像は作らずに失敗になる（次の読み込みでは作れる）', async () => {
  let attempt = 0;
  const loaded = [];
  const ctx = {
    location: { origin: 'https://www.streetboardgame.com' }, languagePrefix: '', encodeURIComponent,
    document: { fonts: { ready: Promise.resolve() }, createElement: () => ({}) },
    loadQRCode: async () => { attempt += 1; if (attempt === 1) throw new Error('qr-unavailable'); return { toCanvas: async () => {} }; },
    loadResultImage: async (src) => { loaded.push(src); return {}; },
    RESULT_QR_SIZE: 180, RESULT_QR_IMAGE_SRC: '/assets/qr-site.png', RESULT_GIRL_IMAGE_SRC: '/assets/girl.webp',
    localizedResultTier: () => { throw new Error('stop-after-images'); },
    Promise,
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc('createChallengeResultCanvas'), ctx);
  await assert.rejects(ctx.createChallengeResultCanvas({ code: 'ABCDEFGH' }), /qr-unavailable/);
  assert.equal(loaded.includes('/assets/qr-site.png'), false, '共通の QR は読まない');
  await assert.rejects(ctx.createChallengeResultCanvas({ code: 'ABCDEFGH' }), /stop-after-images/, '2回目は QR まで進む');
});

// ---- 16：招待画像の作成に失敗したら、押したときだけ作り直す
test('16：招待画像の失敗の表示に「もう一度読み込む」があり、押すと同じ部屋で作り直す', () => {
  const manage = readFileSync(new URL('../../src/challenge-game/views/manage.js', import.meta.url), 'utf8');
  assert.match(manage, /data-action="retry-invitation-image">\$\{escapeHtml\(translateText\('もう一度読み込む'\)\)\}/);
  const events = readFileSync(new URL('../../src/challenge-game/events.js', import.meta.url), 'utf8');
  assert.match(events, /\[data-action="retry-invitation-image"\]'\)\?\.addEventListener\('click', retryInvitationImage\)/);
  let prepared = 0;
  let rendered = 0;
  const ctx = {
    state: { mode: 'manage', room: { code: 'ABCDEFGH' } },
    invitationImage: { key: 'k', busy: false, error: true },
    prepareInvitationImage: () => { prepared += 1; },
    render: () => { rendered += 1; },
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc('retryInvitationImage'), ctx);
  ctx.retryInvitationImage();
  assert.equal(prepared, 1);
  assert.equal(rendered, 1);
  ctx.invitationImage = { key: 'k', busy: true, error: false };
  ctx.retryInvitationImage();
  assert.equal(prepared, 1, '作っている途中・失敗していないときは何もしない');
});

// ---- 26：一時保存が使えなくても作成の画面へ進む
test('26：トップで一時保存が拒否されても、作成の画面へ進む（名前は住所に載せない）', () => {
  const source = readFileSync(new URL('../../src/home/start.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace('export function', 'function');
  const assigned = [];
  const ctx = {
    sessionStorage: { setItem() { throw new Error('SecurityError'); } },
    location: { assign: (url) => assigned.push(url) },
    localizedPath: (path) => path,
    translateText: (text) => text,
    cleanPlayerName,
    JSON, Date, String,
  };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  assert.equal(ctx.startCreatorGame('challenge', 'ちあき'), '');
  assert.deepEqual(assigned, ['/challenge']);
  assert.equal(ctx.startCreatorGame('challenge', ''), '名前を入力してください。', '名前が空のときは今までどおり止める');
  assert.equal(assigned.length, 1);
});

// ---- 13：呼ばれない loadLibrary を消す（公開の API はそのまま）
test('13：画面側の loadLibrary はなく、公開の /api/challenge/library は残る', () => {
  assert.equal(/function loadLibrary\(/.test(game), false);
  assert.match(readFileSync(new URL('../../src/challenge/api.js', import.meta.url), 'utf8'), /path === '\/api\/challenge\/library'/);
});

// ---- 18：画面とサーバーが同じ定数を読む
test('18：問題数の上限と自動掲載の方式は、起動しない共通のファイルから画面とサーバーの両方が読む', async () => {
  const contract = await import('../../src/challenge/contract.js');
  const api = await import('../../src/challenge/api.js');
  assert.equal(contract.AUTOMATIC_BOARD_POLICY, 'auto-best-v1');
  assert.equal(contract.MAX_QUIZ_QUESTIONS, 10);
  assert.equal(api.AUTOMATIC_BOARD_POLICY, contract.AUTOMATIC_BOARD_POLICY);
  assert.equal(api.CHALLENGE_QUESTION_COUNT, contract.MAX_QUIZ_QUESTIONS);
  const entry = readFileSync(new URL('../../challenge_game.js', import.meta.url), 'utf8');
  assert.match(entry, /import \{ MAX_QUIZ_QUESTIONS, AUTOMATIC_BOARD_POLICY \} from '\.\/src\/challenge\/contract\.js';/);
  assert.equal(/AUTOMATIC_BOARD_POLICY = '/.test(entry), false);
  assert.equal(/AUTOMATIC_BOARD_POLICY = '/.test(readFileSync(new URL('../../src/challenge/api.js', import.meta.url), 'utf8')), false);
});
