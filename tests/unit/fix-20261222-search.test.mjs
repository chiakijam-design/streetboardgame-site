// 2026-12-22（見直し G3・③18〜③23）：検索に出る題と説明・住所のそろえ方・読みもの。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SEARCH_META, applySearchMeta, injectSearchCopy, renderIntlGuide, GUIDE_LINKS_JA } from '../../src/content/search-copy.js';
import { INTL_GUIDES } from '../../src/content/intl-guides.js';
import { htmlAliasRedirect } from '../../src/worker/redirects.js';
import { diskAssets } from '../helpers/golden.mjs';
import { renderNotFound } from '../../src/worker/not-found.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const LOCALES = ['ja', 'en', 'es', 'pt'];

test('G3・③20：トップ・お題ライブラリ・About の題と説明は4言語にあり、切れない長さで、探す言葉と「無料」が入る', () => {
  const quiz = { ja: /友達クイズ/, en: /friend quiz/i, es: /quiz/i, pt: /quiz/i };
  const free = { ja: /無料/, en: /free/i, es: /gratis/i, pt: /grátis/i };
  for (const [page, copy] of Object.entries(SEARCH_META)) {
    assert.deepEqual(Object.keys(copy), LOCALES);
    for (const locale of LOCALES) {
      const [title, description] = copy[locale];
      assert.match(title + description, quiz[locale], page + locale);
      assert.match(title + description, free[locale], page + locale);
      const [min, max] = locale === 'ja' ? [60, 100] : [110, 160];
      assert.ok(description.length >= min && description.length <= max, `${page} ${locale} ${description.length}`);
    }
  }
});

test('G3：題・説明・OGP・X・構造化データの説明がそろって入れかわり、本文と、ほかの言語は変わらない', () => {
  const html = read('index.html');
  const out = applySearchMeta(html, 'ja', '/');
  const description = SEARCH_META['/'].ja[1];
  assert.equal(out.split(`content="${description}"`).length - 1, 3);
  const old = /<meta name="description" content="([^"]*)"/.exec(html)[1];
  assert.ok(!out.slice(0, out.indexOf('</head>')).includes(old));
  assert.equal(out.slice(out.indexOf('</head>')), html.slice(html.indexOf('</head>')));
  assert.equal(applySearchMeta(html, 'fr', '/'), html);
  assert.match(injectSearchCopy(html, 'ja', '/'), new RegExp(`<meta name="description" content="${description}"`));
  const sample = '<head><title>a</title><meta name="description" content="b"></head>';
  assert.match(applySearchMeta(sample, 'en', '/challenge/library'), /<title>Friend Quiz Questions/);
});

test('③18・③19：大文字・小文字ちがいの言語の印と、読みものの別の書き方は 301 で1つの住所へ', async () => {
  const go = async (path) => {
    const url = new URL('https://www.streetboardgame.com' + path);
    const response = await htmlAliasRedirect(url, decodeURIComponent(url.pathname));
    return response && [response.status, response.headers.get('location').replace(url.origin, '')];
  };
  assert.deepEqual(await go('/EN/'), [301, '/en/']);
  assert.deepEqual(await go('/EN'), [301, '/en/']);
  assert.deepEqual(await go('/zh-hans/challenge?room=ABCD2345'), [301, '/zh-Hans/challenge?room=ABCD2345']);
  assert.deepEqual(await go('/JA/challenge'), [301, '/challenge']);
  for (const path of ['/en/', '/zh-Hant/challenge', '/xx/', '/guide/', '/guide/friend-quiz-how-to']) assert.equal(await go(path), undefined, path);
  assert.deepEqual(await go('/guide?a=1'), [301, '/guide/?a=1']);
  assert.deepEqual(await go('/guide/index.html'), [301, '/guide/']);
  assert.deepEqual(await go('/guide/friend-quiz-how-to.html'), [301, '/guide/friend-quiz-how-to']);
  assert.deepEqual(await go('/guide/friend-quiz-how-to/'), [301, '/guide/friend-quiz-how-to']);
});

test('③19：/404 と /.gitignore は配らず、ない住所の案内ページはそのまま出る', async () => {
  const assets = diskAssets();
  for (const path of ['/404', '/404.html', '/.gitignore', '/.assetsignore']) assert.equal((await assets.fetch('https://x.test' + path)).status, 404, path);
  assert.equal(read('locale-pages/not-found.html'), read('404.html'));
  for (const locale of ['ja', 'es']) {
    const page = await renderNotFound(new Request('https://x.test/nai'), { ASSETS: assets }, locale);
    assert.equal(page.status, 404);
    assert.match(await page.text(), new RegExp(`<html[^>]* lang="${locale}"`));
  }
});

test('③21：英・西・葡の読みものの一覧は、リンクだけでなく選び方の文がある', () => {
  for (const locale of ['en', 'es', 'pt']) {
    const html = renderIntlGuide(locale, null);
    const text = html.slice(html.indexOf('<main')).split(/<[^<>]*>/).join('');
    assert.ok(text.length > 1900, `${locale} ${text.length}`);
    for (const [, href] of JSON.stringify(INTL_GUIDES[locale].indexParts).matchAll(/\]\(([^)]+)\)/g)) {
      const slug = href.replace(`/${locale}/guide/`, '');
      assert.ok(Object.values(INTL_GUIDES[locale].articles).some((article) => article.slug === slug), href);
    }
  }
});

test('③22・③23：読みものは、ほかの読みもの5本以上からリンクされ、著者は運営者の名前', () => {
  const files = readdirSync(new URL('../../guide/', import.meta.url)).filter((name) => name.endsWith('.html') && name !== 'index.html');
  const pages = files.map((name) => [name.replace('.html', ''), read('guide/' + name)]);
  for (const [name, html] of pages) {
    assert.match(html, /"author":\{"@type":"Person","name":"平川智章","url":"https:\/\/www\.streetboardgame\.com\/legal"\}/, name);
    const from = pages.filter(([other, body]) => other !== name && body.includes(`href="/guide/${name}"`)).length;
    assert.ok(from >= 5, `${name} ${from}`);
  }
  assert.ok(pages.filter(([, html]) => html.includes('href="/product"')).length >= 3);
  for (const slug of ['how-well-do-you-know-me-quiz', 'quiz-score-meaning']) assert.ok(GUIDE_LINKS_JA.some(([href]) => href === '/guide/' + slug));
  assert.match(renderIntlGuide('en', 'questions'), /"author":\{"@type":"Person","name":"Chiaki Hirakawa","url":"https:\/\/www\.streetboardgame\.com\/en\/legal"\}/);
});
