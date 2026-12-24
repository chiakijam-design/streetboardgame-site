// 2026-12-24（本人 OK）：季節の10問パック。季節の間だけ上に出て、過ぎたら自動で下がる。日本語だけ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { SEASONAL_CARDS, SEASONAL_PACKS, activeSeasonalPacks, inSeason, seasonalCard, seasonalPacks } from '../../src/challenge/seasonal-packs.js';
import { SEASONAL_COPY, injectSeasonalBand, renderSeasonalBand } from '../../src/content/seasonal-copy.js';
import { questionPackBySlug, questionPackCards, questionPacks } from '../../src/challenge/packs.js';
import { matchPackPage, renderPackPage, seasonalQuestions } from '../../src/content/search-copy.js';
import { pvPublicPath } from '../../src/analytics/pv-policy.js';
import { LIBRARY_CATALOG } from '../../src/generated/library-catalog.js';

const root = new URL('../../', import.meta.url);
const at = (value) => Date.parse(`${value}+09:00`);

test('季節の期間は日本時間で、初日と最終日を含み、年をまたげる', () => {
  const season = ['12-20', '01-12'];
  assert.equal(inSeason(season, at('2026-12-19T23:59:59')), false);
  assert.equal(inSeason(season, at('2026-12-20T00:00:00')), true);
  assert.equal(inSeason(season, at('2027-01-12T23:59:59')), true);
  assert.equal(inSeason(season, at('2027-01-13T00:00:00')), false);
  assert.equal(inSeason(['03-01', '04-10'], at('2027-02-28T12:00:00')), false);
  assert.equal(inSeason(['03-01', '04-10'], at('2027-04-10T12:00:00')), true);
});

test('どの季節のパックにも、10問・紹介の文・ひとこと・絵・共有の絵・サイトマップがそろう', async () => {
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  const llms = await readFile(new URL('llms.txt', root), 'utf8');
  const titles = new Set(LIBRARY_CATALOG.flatMap(({ questions }) => questions).map(({ title }) => title));
  assert.equal(new Set(SEASONAL_CARDS.map(({ id }) => id)).size, SEASONAL_CARDS.length);
  for (const card of SEASONAL_CARDS) {
    assert.match(card.id, /^[ST][A-Z]{2}\d{2}$/);
    assert.equal(new Set(card.choices).size, 5, card.id);
    assert.ok(!titles.has(card.title), `${card.title}：前からあるお題と同じ`);
    assert.ok([...card.title].length <= 20 && card.choices.every((choice) => [...choice].length <= 12), card.id);
  }
  for (const pack of seasonalPacks()) {
    assert.ok(!questionPacks(false).some(({ slug }) => slug === pack.slug));
    assert.equal(new Set(pack.questionIds).size, pack.questionIds.length);
    const questions = seasonalQuestions(pack.slug);
    // HLD… のお題は本番のデータベースにだけある（ほかのパックと同じ）。それを除いても10問そろうようにしておく
    const known = new Set(questions.map(({ id }) => id));
    assert.deepEqual(pack.questionIds.filter((id) => !known.has(id) && !id.startsWith('HLD')), []);
    assert.ok(questions.length >= 10, `${pack.slug}：${questions.length}問`);
    const first = pack.questionIds.slice(0, 10);
    const copy = SEASONAL_COPY[pack.slug];
    assert.equal(copy.title, pack.title);
    for (const id of first) assert.ok([...(copy.notes[id] || '')].length >= 30, `${id} のひとこと`);
    assert.deepEqual(Object.keys(copy.notes).sort(), [...first].sort());
    await access(new URL(`.${pack.image}`, root));
    await access(new URL(`assets/pack-share/ja-${pack.slug}.jpg`, root));
    const url = `https://www.streetboardgame.com/challenge/library/${pack.slug}`;
    assert.ok(sitemap.includes(`<loc>${url}</loc>`) && llms.includes(`(${url})`), pack.slug);
    assert.ok(pvPublicPath(`/challenge/library/${pack.slug}`, ['en']));
  }
});

test('季節のパックは日本語だけ。ページは季節が過ぎても開け、ほかの言語へのリンクを出さない', () => {
  assert.deepEqual(seasonalPacks(true), []);
  assert.deepEqual(activeSeasonalPacks(true, at('2026-12-31T12:00:00')), []);
  for (const { slug } of SEASONAL_PACKS) {
    assert.deepEqual(matchPackPage(`/challenge/library/${slug}`), { locale: 'ja', slug });
    assert.equal(matchPackPage(`/en/challenge/library/${slug}`), null);
    assert.equal(questionPackBySlug(slug, true), null);
    const html = renderPackPage(slug, 'ja', seasonalQuestions(slug).slice(0, 10));
    assert.equal((html.match(/data-qid=/g) || []).length, 10);
    assert.doesNotMatch(html, /hreflang="(?:en|es|pt)"|class="pack-langs"|undefined/);
    assert.ok(html.includes(`/challenge?pack=${slug}`));
  }
});

test('季節のお題は、パックを選んだときとお題を名指ししたときだけ使う', () => {
  const pool = LIBRARY_CATALOG.flatMap(({ questions }) => questions);
  assert.ok(pool.every(({ id }) => !seasonalCard(id)));
  const cards = questionPackCards(pool, 'my-year-in-review', false, 10);
  assert.deepEqual(cards.map(({ id }) => id), SEASONAL_PACKS[1].ids.slice(0, 10));
  assert.equal(questionPackCards(pool, 'my-year-in-review', true, 10).length, 0);
  assert.equal(seasonalCard('SNY01').title, 'おせちで最初に取るのは');
  assert.equal(seasonalCard('SNY01', true), null);
});

test('トップの入口は季節の間だけ、「作る」の欄とキャラクターの間に1回だけ入る', async () => {
  const home = await readFile(new URL('index.html', root), 'utf8');
  const winter = injectSeasonalBand(home, at('2026-12-28T12:00:00'));
  assert.equal((winter.match(/data-testid="seasonal-band"/g) || []).length, 1);
  assert.ok(winter.indexOf('id="top-start-form"') < winter.indexOf('seasonal-band'));
  assert.ok(winter.indexOf('data-testid="seasonal-band"') < winter.indexOf('data-testid="top-character-visual"'));
  for (const { slug } of SEASONAL_PACKS) assert.ok(winter.includes(`href="/challenge?pack=${slug}"`));
  assert.equal(injectSeasonalBand(winter, at('2026-12-28T12:00:00')), winter);
  assert.equal(injectSeasonalBand(home, at('2027-02-01T12:00:00')), home);
  assert.equal(renderSeasonalBand(at('2027-02-01T12:00:00')), '');
});
