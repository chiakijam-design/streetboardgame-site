// 2026-12-05（Astra 見直し 12/04 の30・本人OK 12/05）：英語の読みもの「答え合わせのあとの会話」（/en/guide/after-the-reveal-conversation-ideas）。
// 英語だけの記事なので、hreflang は英語と x-default だけ。西・葡の同じ住所は 404。一覧・ほかの英語の記事・英語のトップから案内する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderIntlGuide, renderHomeCopy, matchIntlGuide, intlGuidePaths } from '../../src/content/search-copy.js';
import { INTL_GUIDES } from '../../src/content/intl-guides.js';
import { pvPublicPath } from '../../src/analytics/pv-policy.js';

const root = new URL('../../', import.meta.url);
const ORIGIN = 'https://www.streetboardgame.com';
const PATH = '/en/guide/after-the-reveal-conversation-ideas';
const words = (html) => html.slice(html.indexOf('<main'), html.indexOf('<footer')).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

test('30：英語の答え合わせのあとの記事が、ほかの英語の記事と同じくらいの量で出る', () => {
  assert.deepEqual(matchIntlGuide(PATH), { locale: 'en', key: 'reveal' });
  assert.ok(intlGuidePaths().includes(PATH));
  const html = renderIntlGuide('en', 'reveal');
  assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN + PATH}">`));
  assert.match(html, /<h1>After the Reveal: What to Talk About Once Friends See Your Quiz Answers<\/h1>/);
  assert.match(html, /"datePublished":"2026-12-05"/);
  // 薄い記事にしない：ほかの英語の記事（約1,200〜1,500語）と同じくらい・会話の例・避けること・次に遊ぶ流れがある
  assert.ok(words(html) >= Math.min(words(renderIntlGuide('en', 'questions')), words(renderIntlGuide('en', 'people'))), 'length');
  for (const heading of ['Example: new classmates and a low score', 'Example: a couple and a values question', 'Example: a team warm-up at work', 'What to avoid after the reveal', 'What to play next', 'If the score was low']) {
    assert.ok(html.includes(`<h2>${heading}</h2>`), heading);
  }
  assert.ok((html.match(/data-qid=/g) || []).length >= 8, 'example questions');
  assert.doesNotMatch(html.slice(html.indexOf('<main')), /undefined|\*/);
});

test('30：英語だけの記事なので、代替言語は英語と x-default だけ。西・葡の同じ住所はない', () => {
  const html = renderIntlGuide('en', 'reveal');
  const alternates = html.match(/<link rel="alternate" hreflang="[^"]+"/g);
  assert.deepEqual(alternates, ['<link rel="alternate" hreflang="en"', '<link rel="alternate" hreflang="x-default"']);
  // ほかの言語へのリンクは、その言語の読みもの一覧へ
  assert.match(html, /<a href="\/es\/guide\/" hreflang="es"/);
  assert.match(html, /<a href="\/pt\/guide\/" hreflang="pt"/);
  assert.equal(matchIntlGuide('/es/guide/after-the-reveal-conversation-ideas'), null);
  assert.equal(matchIntlGuide('/pt/guide/after-the-reveal-conversation-ideas'), null);
  // 共通の2本は今までどおり4つの代替言語
  for (const locale of Object.keys(INTL_GUIDES)) {
    for (const key of ['questions', 'people']) {
      assert.equal((renderIntlGuide(locale, key).match(/<link rel="alternate"/g) || []).length, 4, `${locale} ${key}`);
    }
  }
});

test('30：英語の一覧・ほかの英語の記事・英語のトップから案内し、サイトマップ・llms.txt・PV の対象に入る', async () => {
  const link = `href="${PATH}"`;
  assert.ok(renderIntlGuide('en', null).includes(link), 'index');
  assert.ok(renderIntlGuide('en', 'questions').includes(link), 'questions');
  assert.ok(renderIntlGuide('en', 'people').includes(link), 'people');
  assert.ok(renderHomeCopy('en').includes(link), 'home');
  for (const locale of ['es', 'pt']) assert.ok(!renderIntlGuide(locale, null).includes('after-the-reveal'), locale);
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  assert.ok(sitemap.includes(`<loc>${ORIGIN + PATH}</loc>\n    <lastmod>2026-12-22</lastmod>`), 'sitemap'); // 2026-12-22：著者を運営者の名前にした
  const llms = await readFile(new URL('llms.txt', root), 'utf8');
  assert.ok(llms.includes(ORIGIN + PATH));
  assert.equal(pvPublicPath(PATH, ['en', 'es', 'pt']), '/guide/after-the-reveal-conversation-ideas');
});
