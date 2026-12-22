// 2026-12-04（Astra 見直し02・11）
// 02：「次は私が出題する」で引き継いだ短いクイズで「名前入力に戻る」→名前を確定しても、問題・答え・位置・掲載同意が残ること。
// 11：同じ部屋を印なしで開き直したら、参加と次の出題の数え方がそろう（どちらも印なし）こと。
import test from 'node:test';
import { cleanPlayerName } from '../../src/challenge/name.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { challengeGameSource } from '../helpers/challenge-game-source.mjs';
import { validQuizLength } from '../../src/challenge/length.js';
import { rememberShareArrival, shareVia } from '../../src/analytics/client-share-funnel.js';

const game = challengeGameSource();
const fnSrc = (name) => {
  const start = game.indexOf(`function ${name}(`);
  const rest = game.slice(start);
  const next = rest.slice(1).search(/\n(?:async )?function /);
  return next < 0 ? rest : rest.slice(0, next + 1);
};

function renameDraft(cardCount, answers) {
  const cards = Array.from({ length: cardCount }, (_, index) => ({ id: `USR${index}`, title: `問${index}`, choices: ['a', 'b', 'c', 'd', 'e'] }));
  const saved = [];
  let next = null;
  const ctx = {
    QUESTION_COUNT: 10,
    validQuizLength,
    cleanPlayerName,
    document: { getElementById: (id) => (id === 'creator-name' ? { value: '新しい名前' } : null) },
    showNameRequired: () => { throw new Error('name required'); },
    state: { renamingDraft: true, creatorName: '前の名前', cards, answers, questionIndex: 1, questionSubmissionConsent: false, mode: 'create' },
    saveCreatorDraft: (value) => saved.push(value),
    setState: (value) => { next = value; },
    allCards: Array.from({ length: 30 }, (_, index) => ({ id: `Q${index}`, title: `共通${index}`, choices: ['a', 'b', 'c', 'd', 'e'] })),
    questionPackBySlug: () => null,
    questionPackCards: () => [],
    pickChallengeCards: (pool, count) => pool.slice(0, count),
    toCreatorDraftCard: (card) => ({ ...card }),
    preferredPackSlug: '', preferredCardId: '', isEnglish: false,
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc('startCreate'), ctx);
  ctx.startCreate();
  return { next, saved, cards };
}

for (const count of [1, 3, 10]) {
  test(`02：${count}問の下書きで名前だけ変えると、問題・答え・位置・掲載同意が残る`, () => {
    const { next, saved, cards } = renameDraft(count, [2]);
    assert.equal(next.creatorName, '新しい名前');
    assert.equal(next.mode, 'creator-edit');
    assert.deepEqual(next.cards.map((card) => card.id), cards.map((card) => card.id));
    assert.deepEqual(next.answers, [2]);
    assert.equal(next.questionIndex, 1);
    assert.equal(next.questionSubmissionConsent, false);
    assert.equal(next.renamingDraft, false);
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0].cards.map((card) => card.id), cards.map((card) => card.id));
  });
}

const store = () => {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
};

test('11：LINE の印付きで開いたあと、同じ部屋を印なしで開き直すと、参加も次の出題も印なしになる', () => {
  const storage = store();
  assert.equal(rememberShareArrival('?room=ABCD2345&utm_source=line&utm_medium=social', storage), 'line');
  assert.equal(shareVia(storage, 'ABCD2345', 'joined'), 'line');
  assert.equal(shareVia(storage, 'ABCD2345', 'created'), 'line');
  assert.equal(rememberShareArrival('?room=ABCD2345', storage), '');
  assert.equal(shareVia(storage, 'ABCD2345', 'joined'), '');
  assert.equal(shareVia(storage, 'ABCD2345', 'created'), '');
});

test('11：印なしで開いても、ほかの部屋の印は消さない', () => {
  const storage = store();
  rememberShareArrival('?room=ROOMAAAA&utm_source=line', storage);
  rememberShareArrival('?room=ROOMBBBB', storage);
  assert.equal(shareVia(storage, 'ROOMAAAA', 'joined'), 'line');
  assert.equal(shareVia(storage, 'ROOMBBBB', 'joined'), '');
});
