import { PUBLIC_LOCALE_PAGES } from '../../src/generated/public-locale-pages.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';


test('内容ハッシュ付き本番JavaScript・CSSだけを長期キャッシュする', async () => {
  const headers = await readFile('_headers', 'utf8');
  assert.match(headers, /\/dist\/\*[\s\S]*Cache-Control: public, max-age=31536000, immutable/);
  assert.match(headers, /\/assets\/vendor\/\*[\s\S]*Cache-Control: public, max-age=31536000, immutable/);
  assert.doesNotMatch(headers, /^\/accessibility\.css$/m);
  assert.doesNotMatch(headers, /^\/question-card\.css$/m);
  assert.doesNotMatch(headers, /^\/\*\.js$/m);
  assert.match(headers, /\/assets\/ogp-challenge-v4\.jpg[\s\S]*?Cache-Control: public, max-age=300, must-revalidate/);

  const buildScript = await readFile('tools/build-js.mjs', 'utf8');
  assert.match(buildScript, /const STYLE_ENTRIES = \{/);
  assert.match(buildScript, /data-build-style/);
  const character = await readFile('prototype_character.jsx', 'utf8');
  assert.match(character, /file: 'girl-full-960\.webp'/);
  assert.doesNotMatch(character, /file: 'girl-full\.png'/);
  for (const [htmlPath, marker] of [
    ['index.html', 'accessibility'],
    ['challenge.html', 'question_card'],
    ['terms.html', 'legal'],
  ]) {
    const html = await readFile(htmlPath, 'utf8');
    assert.match(html, new RegExp(`data-build-style="${marker}"`), htmlPath);
    if (htmlPath === 'challenge.html') {
      assert.match(html, /<style data-build-style="question_card">/, htmlPath);
    } else {
      assert.match(html, new RegExp(`href="/dist/[a-z0-9-]+-[a-f0-9]{12}\\.css"`), htmlPath);
    }
  }
});

test('sitemapは正規URL・正確な更新日だけを掲載する', async () => {
  const sitemap = await readFile('sitemap.xml', 'utf8');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const lastModifiedDates = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
  assert.equal(new Set(locations).size, locations.length);
  assert.equal(lastModifiedDates.length, locations.length);
  const locationSet = new Set(locations);
  assert.equal(locationSet.has('https://www.streetboardgame.com/challenge'), true);
  assert.equal(locationSet.has('https://www.streetboardgame.com/live'), false);
  assert.equal(locations.some((location) => location.includes('?')), false);
  assert.equal(sitemap.includes('<changefreq>'), false);
  assert.equal(sitemap.includes('<priority>'), false);
  assert.equal(lastModifiedDates.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)), true);
  const todayInJapan = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  assert.equal(lastModifiedDates.every((date) => date <= todayInJapan), true);
  const lastModifiedByUrl = new Map(locations.map((location, index) => [location, lastModifiedDates[index]]));
  for (const policy of ['terms', 'privacy', 'legal', 'content-guidelines', 'minor-policy']) {
    const html = await readFile(`${policy}.html`, 'utf8');
    const revision = html.match(/<p class="meta">(\d{4}-\d{2}-\d{2})<\/p>/)?.[1];
    assert.ok(revision, policy);
    assert.equal(lastModifiedByUrl.get(`https://www.streetboardgame.com/${policy}`), revision, policy);
    // 2026-12-18（本人 OK・AdSense の直し）：英語・スペイン語・ポルトガル語の規約などはサイトマップに載せない（ページは開ける・検索除外にはしない）。
    for (const prefix of ['/en', '/es', '/pt']) {
      assert.equal(locationSet.has(`https://www.streetboardgame.com${prefix}/${policy}`), false, `${prefix}/${policy}`);
    }
  }
  // 各ページに実際に行った内容の更新日を記録する。
  assert.equal(lastModifiedByUrl.get('https://www.streetboardgame.com/'), '2026-12-22'); // 2026-12-22（見直し G3・③20）：題・説明を書き直した
  assert.equal(lastModifiedByUrl.get('https://www.streetboardgame.com/challenge/library'), '2026-12-22'); // 2026-12-22（見直し ③20）：題・説明を書き直した
  // 2026-11-27 (Codex review 11/26 #2-5): the creator and guide titles now say what the page is for.
  for (const updatedUrl of [
    'https://www.streetboardgame.com/challenge-guide',
    'https://www.streetboardgame.com/en/challenge-guide',
  ]) assert.equal(lastModifiedByUrl.get(updatedUrl), '2026-11-27', updatedUrl);
  assert.equal(lastModifiedByUrl.get('https://www.streetboardgame.com/challenge'), '2026-12-22'); // 2026-12-22：参加の上限を500人に
  // 2026-12-05（F1 Gemini 13）：英語のクイズ作成ページに英語の読みもののリンクを足した
  assert.equal(lastModifiedByUrl.get('https://www.streetboardgame.com/en/challenge'), '2026-12-22');
  // Search-indexed locales only: ja (no prefix), en, es and pt (2026-11-15).
  assert.equal(locations.some((location) => /^https:\/\/www\.streetboardgame\.com\/(?!(?:en|es|pt)\/)[a-z]{2}(?:-[A-Za-z]+)?\//.test(location)), false);
  assert.equal(locationSet.has('https://www.streetboardgame.com/es/challenge'), true);
  assert.equal(locationSet.has('https://www.streetboardgame.com/pt/challenge'), true);
});

test('公開説明は現行の二本立てと答え合わせ中心の方針に統一する', async () => {
  const challenge = await readFile('challenge.html', 'utf8');
  const top = await readFile('index.html', 'utf8');
  const topApp = await readFile('prototype_app.jsx', 'utf8');
  const englishTop = await readFile(PUBLIC_LOCALE_PAGES['/en'].slice(1), 'utf8');

  assert.doesNotMatch(challenge, /友達や家族/);
  assert.doesNotMatch(top, /相手を理解できるまで、何度でも挑戦できます/);
  assert.doesNotMatch(topApp, /家族や友達/);
  assert.doesNotMatch(englishTop, /who (?:knows|understands) you best/i);
  assert.match(englishTop, /Choose your correct answers/);
});

test('運営画面は検索除外・キャッシュ禁止・参照元非送信を重ねて指定する', async () => {
  const headers = await readFile('_headers', 'utf8');
  // 2026-12-04（W1）：運営の画面の段は _worker.js から src/worker/ops-page.js に移した（中身は同じ）。
  const worker = await readFile('src/worker/ops-page.js', 'utf8');

  for (const route of ['/question-ops']) {
    const escapedRoute = route.replace('/', '\\/');
    assert.match(headers, new RegExp(`${escapedRoute}[\\s\\S]*?Referrer-Policy: no-referrer[\\s\\S]*?X-Robots-Tag: noindex, nofollow, noarchive[\\s\\S]*?Cache-Control: no-store`));
  }
  assert.equal((worker.match(/headers\.set\('referrer-policy', 'no-referrer'\)/g) || []).length >= 1, true);
});
