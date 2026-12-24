// 2026-12-24（改善案3）：答え合わせレポートの「よく分かっていた分野」と「意外にズレた分野」に、同じ分野を出さない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReviewContext, inferReviewCategory } from '../../src/core/review.js';
import { getChallengeReviewLines } from '../../src/challenge/result.js';
import { LIBRARY_CATALOG } from '../../src/generated/library-catalog.js';

const report = (cards, hits) => getChallengeReviewLines({ score: hits.filter(Boolean).length, participant: { name: 'ゆう' }, creatorName: 'ちあき',
  answers: cards.map((card, index) => ({ card, match: Boolean(hits[index]) })) });

test('お題の分野：はっきり分かるものだけに付け、分からないものを「性格・価値観」にしない', () => {
  for (const [title, category] of [['好きな寿司は', 'food'], ['初デートといえば', 'outing'], ['ちいかわで1番好きなキャラは', 'entertainment'],
    ['自分の趣味は', 'personality'], ['家族に分かってほしいのは', ''], ['今ほしいのは?', ''], ['部屋着に求めるのは', 'lifestyle']]) {
    assert.equal(inferReviewCategory({ title }), category, title);
  }
});

test('5,000通りの答え方で、同じ分野・空の名前が出ない', () => {
  const pool = LIBRARY_CATALOG.flatMap(({ questions }) => questions);
  let seed = 7;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 5000; round += 1) {
    const cards = Array.from({ length: 10 }, () => pool[Math.floor(random() * pool.length)]);
    const rate = random(), hits = cards.map(() => random() < rate);
    const context = createReviewContext(hits.map((match) => ({ match })), cards);
    if (context.hit) assert.notEqual(context.hit, context.miss);
    const lines = report(cards, hits);
    assert.doesNotMatch(lines.join('\n'), /undefined|「」/);
    const [hit, miss] = [lines[1], lines[2]].map((line) => /「([^」]+)」/.exec(line)?.[1]);
    if (hits.some(Boolean) && hits.some((value) => !value)) assert.ok(hit && miss);
  }
});

test('全部が同じ分野のときは、お題の名前で書く', () => {
  const cards = Array.from({ length: 10 }, (_, index) => ({ title: `好きな料理その${index + 1}は` }));
  const lines = report(cards, cards.map((_, index) => index < 5));
  assert.equal(lines[1], 'よく分かっていたお題：「好きな料理その1は」。ちあきさんらしさをよく読めています。');
  assert.equal(lines[2], '意外にズレたお題：「好きな料理その10は」。まだ知らなかった一面が見つかりました。');
  assert.match(lines[3], /「好きな料理その6は」/);
  assert.match(report(cards, cards.map((_, index) => index < 7))[1], /^よく分かっていた分野：「食べ物・日常の好み」/);
});
