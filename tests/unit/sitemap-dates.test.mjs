// 2026-11-27 (Codex review 11/26 #2-14): a page's main text and its sitemap date change together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SOURCES, fingerprint, modifiedDate, pageText, sitemapDate } from '../../tools/update-sitemap-dates.mjs';

test('pages listed in data/sitemap-sources.json have an up-to-date <lastmod>', async () => {
  const root = new URL('../../', import.meta.url);
  const record = JSON.parse(await readFile(new URL('data/sitemap-sources.json', root), 'utf8'));
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  for (const url of Object.keys(SOURCES)) {
    assert.equal(record[url]?.fingerprint, await fingerprint(url), `${url} changed: run node tools/update-sitemap-dates.mjs`);
    assert.equal(sitemapDate(sitemap, url), record[url].lastmod, `${url}: sitemap date differs from data/sitemap-sources.json`);
  }
});

// 2026-12-26：日付だけ新しいページを作らない
test('読みものの sitemap の日付は、そのページに書いた更新日（dateModified）と同じ', async () => {
  const root = new URL('../../', import.meta.url);
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  let checked = 0;
  for (const [url, [{ file }]] of Object.entries(SOURCES)) {
    if (!file?.startsWith('guide/')) continue;
    const html = await readFile(new URL(file, root), 'utf8'), date = modifiedDate(html);
    if (!date) continue; // 一覧のページ
    checked += 1;
    assert.equal(sitemapDate(sitemap, url), date, file);
    const shown = html.match(/更新日：(\d+)年(\d+)月(\d+)日/);
    if (shown) assert.equal(`${shown[1]}-${shown[2].padStart(2, '0')}-${shown[3].padStart(2, '0')}`, date, file);
  }
  assert.ok(checked >= 28, String(checked));
});

test('CSS の名前や日付だけが変わっても指紋は変わらず、文が変われば変わる', () => {
  const page = (css, date, text) => `<title>題</title><link href="/dist/${css}.css"><main><p>更新日：${date}</p><p>${text}</p></main>`;
  assert.equal(pageText(page('a', '2026年12月1日', '本文')), pageText(page('b', '2026年12月9日', '本文')));
  assert.notEqual(pageText(page('a', '2026年12月1日', '本文')), pageText(page('a', '2026年12月1日', '別の文')));
});
