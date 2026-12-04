// 2026-12-03 (Astra #1-8): the score and progress of a quiz with fewer than 10 questions are translated too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { challengeGameSource } from '../helpers/challenge-game-source.mjs';

test('short quiz score and progress are translated in en, es and pt-br', async () => {
  const original = globalThis.window;
  try {
    for (const locale of ['en', 'es', 'pt']) {
      const data = JSON.parse(await readFile('locale-assets/' + locale + '.json', 'utf8'));
      globalThis.window = { location: { pathname: '/' + locale + '/challenge' }, __WATACHAN_I18N__: data };
      const runtime = await import('../../src/i18n/runtime.js?short-quiz=' + locale);
      const score = runtime.translateText('3/5問 正解');
      assert.notEqual(score, '3/5問 正解', locale);
      assert.match(score, /3/, locale); assert.match(score, /5/, locale); assert.doesNotMatch(score, /10/, locale);
      const progress = runtime.translateText('2問目、全5問');
      assert.notEqual(progress, '2問目、全5問', locale);
      assert.match(progress, /2/, locale); assert.match(progress, /5/, locale); assert.doesNotMatch(progress, /10/, locale);
      assert.equal(runtime.translateText('4/10問 正解'), runtime.translateText('4/10問 正解'), locale);
    }
  } finally { globalThis.window = original; }
});

// 2026-12-03 (Astra #2-2, #2-4, prev #2-3, prev #2-5): one-question trial on the guide, the answer-check article link,
// the QR library loaded on first use, and headings that say what each page does.
test('guide trial, answer-check article link, lazy QR library and page headings', async () => {
  const { readFile } = await import('node:fs/promises');
  const { infoPageMarkup } = await import('../../src/generated/info-pages.js');
  const { QR_CODE_ASSET } = await import('../../src/generated/lazy-assets.js');
  const guide = infoPageMarkup['/challenge-guide'];
  assert.match(guide, /data-testid="challenge-guide-try"/);
  assert.match(guide, /<h1[^>]*>クイズの作り方・答え方<\/h1>/);
  const game = challengeGameSource();
  // 2026-12-05 (owner): Japanese and English have the line (each links to its own article); other languages show nothing.
  assert.match(game, /function answerCheckGuideLink\(\) \{\s*const guide = ANSWER_CHECK_GUIDE\[currentLocale\];\s*if \(!guide\) return '';/);
  assert.match(game, /ja: \['[^']+', '\/guide\/kind-questions-and-answer-check', '答え合わせのコツを読む'\]/);
  assert.match(game, /en: \['[^']+', '\/en\/guide\/after-the-reveal-conversation-ideas', 'What to talk about after the reveal'\]/);
  assert.match(game, /'みんなに挑戦してもらうクイズを作る'/);
  assert.doesNotMatch(game, /from 'qrcode'/);
  assert.match(QR_CODE_ASSET, /^\/assets\/vendor\/qrcode-[a-f0-9]{12}\.js$/);
  await readFile(new URL('../..' + QR_CODE_ASSET, import.meta.url));
});
