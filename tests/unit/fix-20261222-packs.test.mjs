// 2026-12-22（見直し G4）：10問パックのページに、そのページだけの中身（お題ごとのひとこと・答えの割れ方）がある。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK_NOTES, PACK_STATS } from '../../src/content/pack-notes.js';
import { PACK_SLUGS, SEARCH_COPY_LOCALES, renderPackPage } from '../../src/content/search-copy.js';

const plain = (html) => html.split(/<[^<>]*>/).join('');
const main = (html) => html.slice(html.indexOf('<main'));

test('G4：ひとことは4言語とも90個で、同じ文や同じ書き出しの使い回しがない', () => {
  assert.deepEqual(Object.keys(PACK_NOTES), SEARCH_COPY_LOCALES);
  for (const locale of SEARCH_COPY_LOCALES) {
    const notes = Object.values(PACK_NOTES[locale]);
    assert.equal(notes.length, 90, locale);
    assert.equal(new Set(notes).size, 90, locale);
    assert.equal(new Set(notes.map((note) => note.slice(0, locale === 'ja' ? 10 : 22))).size, 90, `${locale} の書き出し`);
    for (const note of notes) assert.ok(note.length >= (locale === 'ja' ? 30 : 60) && note.length <= (locale === 'ja' ? 110 : 190), note);
  }
});

test('G4：数字は割合だけで、70のお題に2つまで。人数や8件に届かない答えは出さない', () => {
  for (const [id, [top, hit]] of Object.entries(PACK_STATS)) {
    assert.ok(PACK_NOTES.ja[id], id);
    assert.ok(top.length <= 2 && hit > 0 && hit < 100, id);
    for (const [, share] of top) assert.ok(share >= 9 && share <= 90, id);
  }
});

test('G4：お題が公開中の並びのときだけひとこと・数字が付き、入れかわったお題や、なくなった選択肢には付かない', () => {
  const choices = ['おにぎり', 'スイーツ', 'ホットスナック', 'カフェラテ', 'ガム'];
  const html = renderPackPage('easy-first-meeting', 'ja', [
    { id: 'Q001', title: 'コンビニでつい買うなら', choices }, { id: 'ZZZ1', title: '新しいお題', choices }]);
  assert.match(html, /スイーツ 21%/);
  assert.doesNotMatch(html, /グミ 42%/);
  assert.equal(html.split('class="wata-guide__note"').length - 1, 1);
  const spanish = renderPackPage('easy-first-meeting', 'es');
  assert.doesNotMatch(spanish, /wata-guide__stats"/);
});

test('G4：どのページも、全部のパックに共通の文は4分の1まで（前は日本語36%・ほか28〜30%）', () => {
  for (const locale of SEARCH_COPY_LOCALES) {
    const pages = PACK_SLUGS.map((slug) => main(renderPackPage(slug, locale, locale === 'ja' ? Object.keys(PACK_NOTES.ja)
      .slice(PACK_SLUGS.indexOf(slug) * 10, PACK_SLUGS.indexOf(slug) * 10 + 10).map((id) => ({ id, title: id, choices: ['a', 'b', 'c', 'd', 'e'] })) : null))
      .split(/<\/(?:p|li|h1|h2|a|dt|dd|section)>/).map(plain).map((line) => line.trim()).filter(Boolean));
    const common = pages.reduce((left, lines) => left.filter((line) => lines.includes(line)), [...new Set(pages[0])]);
    const size = (lines) => lines.join('').length;
    for (const [index, lines] of pages.entries()) assert.ok(size(common) / size(lines) < 0.25, `${locale} ${PACK_SLUGS[index]} ${(size(common) / size(lines)).toFixed(2)}`);
  }
});
