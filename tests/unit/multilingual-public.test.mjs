import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import worker from '../../_worker.js';
import { PUBLIC_LOCALES } from '../../src/generated/public-locales.js';
import { readdir } from 'node:fs/promises';
import { switchLocalePath, LOCALE_DETAILS } from '../../src/i18n/locales.js';

// Text outside tags, comments, scripts and styles (a small scanner, not a sanitizer).
function visibleText(html) {
  const lower = html.toLowerCase();
  let text = '';
  let index = 0;
  while (index < html.length) {
    const open = html.indexOf('<', index);
    if (open < 0) { text += html.slice(index); break; }
    text += html.slice(index, open);
    let close;
    if (html.startsWith('<!--', open)) close = html.indexOf('-->', open + 4) + 3;
    else if (/^<(?:script|style)\b/.test(lower.slice(open, open + 8))) {
      const name = lower.startsWith('<script', open) ? 'script' : 'style';
      const end = lower.indexOf('</' + name, open);
      close = end < 0 ? html.length : html.indexOf('>', end) + 1;
    } else close = html.indexOf('>', open) + 1;
    index = close > open ? close : html.length;
  }
  return text;
}

const publicPages = ['/','/challenge', '/challenge/library', '/challenge-guide', '/about', '/product', '/terms', '/privacy', '/legal', '/content-guidelines', '/minor-policy'];
test('new fixed public copy does not silently fall back to Japanese on English pages', async () => {
  for (const name of (await readdir('locale-pages')).filter(name => name.startsWith('en-') && name.endsWith('.html'))) {
    const html = await readFile('locale-pages/' + name, 'utf8');
    const visibleCopy = visibleText(html);
    assert.doesNotMatch(visibleCopy, /[ぁ-んァ-ヶ一-龠]/, name);
  }
});
const cache = new Map();
const env = { ASSETS: { async fetch(request) {
  let path = new URL(request.url).pathname;
  if (['/', '/about', '/product'].includes(path)) path = '/index.html';
  if (path === '/challenge') path = '/challenge.html';
  if (!cache.has(path)) {
    try { cache.set(path, await readFile(new URL('../..' + path, import.meta.url))); }
    catch { return new Response('Not Found', { status: 404 }); }
  }
  return new Response(cache.get(path), { headers: { 'content-type': path.endsWith('.json') ? 'application/json' : 'text/html' } });
} } };

test('すべての公開言語ページに代替リンクがあり、検索対象の4言語をサイトマップに掲載する', async () => {
  assert.equal(PUBLIC_LOCALES.length, 34);
  const sitemap = await readFile(new URL('../../sitemap.xml', import.meta.url), 'utf8');
  const titles = new Set();
  const descriptions = new Set();
  for (const locale of PUBLIC_LOCALES) for (const path of publicPages) {
    const route = switchLocalePath(path, locale);
    const response = await worker.fetch(new Request('https://www.streetboardgame.com' + route), env);
    assert.equal(response.status, 200, route);
    const html = await response.text();
    assert.match(html, new RegExp(`lang="${locale}"`), route);
    if (locale !== 'ja') assert.ok(html.includes(`dir="${LOCALE_DETAILS[locale].direction}"`), route);
    assert.ok(html.includes(`rel="canonical" href="https://www.streetboardgame.com${route}"`), route);
    assert.match(html, /<title>[^<]+<\/title>/, route);
    assert.match(html, /name="description" content="[^"]+"/, route);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const description = html.match(/name="description" content="([^"]+)"/)[1];
    assert.ok(!titles.has(`${locale}:${title}`), route + ' unique page title within locale');
    assert.ok(!descriptions.has(`${locale}:${description}`), route + ' unique description within locale');
    titles.add(`${locale}:${title}`);
    descriptions.add(`${locale}:${description}`);
    assert.equal((html.match(/name="google-adsense-account"/g) || []).length, 1, route);
    const indexed = ['ja', 'en', 'es', 'pt'].includes(locale);
    // 2026-12-18（本人 OK・AdSense の直し）：英西葡の規約など5ページは検索に出すがサイトマップには載せない。
    const policyPage = ['/terms', '/privacy', '/legal', '/content-guidelines', '/minor-policy'].includes(path);
    const inSitemap = indexed && (locale === 'ja' || !policyPage);
    assert.equal(sitemap.includes(`<loc>https://www.streetboardgame.com${route}</loc>`), inSitemap, route);
    if (indexed) assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /noindex/, route);
    else assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow', route);
  }
  // 44 stable pages plus the 36 pack pages (9 packs x ja/en/es/pt, 2026-11-16),
  // plus the Japanese guide pages (2026-11-25: /guide/ and its articles).
  // 2026-11-27 (Codex review 11/26 #2-1): + the en/es/pt guides (3 lists and 6 articles).
  // 2026-12-05 (Astra review 12/04 #30): + the English-only article on talking after the reveal.
  // 2026-12-18 (AdSense fix): + ten more Japanese articles.
  // 2026-12-18（本人 OK）：英西葡の規約など15ページをサイトマップから外した。
  assert.equal((sitemap.match(/<loc>/g) || []).length, 111); // 2026-12-24：季節の10問パック2つ（日本語だけ）・「みんなの答え」と数字の読みもの13ページを足した
  for (const [, location] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    assert.doesNotMatch(location, /[?#]|\/manage|\/ranking|\/remote/);
  }
});
