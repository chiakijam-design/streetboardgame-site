// 2026-12-24（本人 OK・改善案7）：テーマ別の「○○編」。日本語だけ。招待の文・カードの題・結果の画像の題が、その編の言葉に変わる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { THEME_PACKS, themeForCards } from '../../src/challenge/theme-packs.js';
import { SEASONAL_CARDS, jaOnlyPacks, themePacks } from '../../src/challenge/seasonal-packs.js';
import { THEME_COPY } from '../../src/content/theme-copy.js';
import { questionPackBySlug, questionPackCards, questionPacks } from '../../src/challenge/packs.js';
import { matchPackPage, renderPackPage, seasonalQuestions } from '../../src/content/search-copy.js';
import { challengeInvitePayload } from '../../src/platform/inviteShare.js';
import { readRoomShareInfo, roomShareCopy } from '../../src/challenge/share-meta.js';
import { pvPublicPath } from '../../src/analytics/pv-policy.js';
import { LIBRARY_CATALOG } from '../../src/generated/library-catalog.js';

const root = new URL('../../', import.meta.url);
const pool = LIBRARY_CATALOG.flatMap(({ questions }) => questions);
const draft = (slug) => questionPackCards(pool, slug, false, 10).map((card) => ({ ...card, sourceId: card.id }));

test('どの編にも、10問・紹介の文・ひとこと・絵・共有の絵・サイトマップがそろう', async () => {
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  const llms = await readFile(new URL('llms.txt', root), 'utf8');
  const titles = new Set(pool.map(({ title }) => title));
  const all = SEASONAL_CARDS.map(({ title }) => title);
  assert.equal(new Set(all).size, all.length);
  const slugs = new Set([...questionPacks(false), ...jaOnlyPacks()].map(({ slug }) => slug));
  for (const pack of THEME_PACKS) {
    assert.ok(!questionPacks(false).some(({ slug }) => slug === pack.slug));
    assert.deepEqual(pack.ids, pack.cards.map(({ id }) => id));
    for (const card of pack.cards) {
      assert.match(card.id, new RegExp(`^${pack.theme.prefix}\\d{2}$`));
      assert.equal(new Set(card.choices).size, 5, card.id);
      assert.ok(!titles.has(card.title), `${card.title}：前からあるお題と同じ`);
      assert.ok([...card.title].length <= 20 && card.choices.every((choice) => [...choice].length <= 12), card.id);
    }
    const copy = THEME_COPY[pack.slug];
    assert.equal(copy.title, pack.title);
    assert.deepEqual(Object.keys(copy.notes).sort(), pack.ids.slice(0, 10).sort());
    for (const slug of copy.related) assert.ok(slugs.has(slug), slug);
    for (const [slug] of copy.guides) await access(new URL(`guide/${slug}.html`, root));
    await access(new URL(`.${pack.image}`, root));
    await access(new URL(`assets/pack-share/ja-${pack.slug}.jpg`, root));
    const url = `https://www.streetboardgame.com/challenge/library/${pack.slug}`;
    assert.ok(sitemap.includes(`<loc>${url}</loc>`) && llms.includes(`(${url})`), pack.slug);
    assert.ok(pvPublicPath(`/challenge/library/${pack.slug}`, ['en']));
  }
});

test('○○編は日本語だけ。ページが開き、10問が並ぶ', () => {
  assert.deepEqual(themePacks(true), []);
  for (const { slug } of THEME_PACKS) {
    assert.deepEqual(matchPackPage(`/challenge/library/${slug}`), { locale: 'ja', slug });
    assert.equal(matchPackPage(`/en/challenge/library/${slug}`), null);
    assert.equal(questionPackBySlug(slug, true), null);
    assert.equal(draft(slug).length, 10);
    const html = renderPackPage(slug, 'ja', seasonalQuestions(slug).slice(0, 10));
    assert.equal((html.match(/data-qid=/g) || []).length, 10);
    assert.doesNotMatch(html, /hreflang="(?:en|es|pt)"|undefined/);
    assert.ok(html.includes(`/challenge?pack=${slug}`));
  }
});

test('どの編かは、お題の半分以上がその編のときだけ決まる', () => {
  const cards = draft('love-story');
  const other = pool.slice(0, 10).map((card) => ({ ...card, sourceId: card.id }));
  assert.equal(themeForCards(cards).name, '恋愛編');
  assert.equal(themeForCards([...cards.slice(0, 5), ...other.slice(0, 5)]).name, '恋愛編');
  assert.equal(themeForCards([...cards.slice(0, 4), ...other.slice(0, 6)]), null);
  assert.equal(themeForCards(other), null);
  for (const value of [null, [], [null], [{}]]) assert.equal(themeForCards(value), null);
});

test('招待の文と題が編の言葉になる。ほかのクイズとほかの言語は今までのまま', () => {
  const room = { code: 'ABCD2345', creatorName: 'みさき', cards: draft('oshi-fan-life') };
  const ja = challengeInvitePayload({ origin: 'https://www.streetboardgame.com', locale: 'ja', room });
  assert.match(ja.text, /^みさきの「わたし理解度診断」推し活編📒\n私の推し活、どこまで知ってる？\n/);
  assert.match(ja.text, /10問やってみて👇\nhttps:\/\/www\.streetboardgame\.com\/challenge\?room=ABCD2345$/);
  assert.equal(ja.title, 'わたし理解度診断 推し活編');
  assert.doesNotMatch(challengeInvitePayload({ origin: 'https://www.streetboardgame.com', locale: 'en', room }).text, /推し活/);
  const plain = challengeInvitePayload({ origin: 'https://www.streetboardgame.com', locale: 'ja', room: { ...room, cards: pool.slice(0, 10) } });
  assert.match(plain.text, /私のこと、ちゃんと分かってるよね？/);
});

test('招待のカードの題：番号だけを読んで編を決め、悪い名前は出さない', async () => {
  const row = (ids, count = 10, name = 'みさき') => ({ REMOTE_DB: { prepare: () => ({ bind: () => ({ first: async () => ({ creator_name: name, card_count: count, source_ids: ids, expires_at: Date.now() + 1000 }) }) }) } });
  const school = THEME_PACKS[2].ids.slice(0, 10).join(',');
  const info = await readRoomShareInfo(row(school), 'ABCD2345');
  assert.deepEqual(roomShareCopy('ja', info), { title: 'みさきさんからの挑戦｜学校での私、ちゃんと見てる？', description: 'わたし理解度診断の学校編。10問の答えを当てよう。登録不要。' });
  assert.doesNotMatch(JSON.stringify(roomShareCopy('en', info)), /学校/);
  assert.match(roomShareCopy('ja', await readRoomShareInfo(row(school, 10, 'ブス'), 'ABCD2345')).title, /^友だちからの挑戦/);
  for (const ids of [null, '', 'Q001,Q002', 'TSC01,TSC02,TSC03']) assert.equal((await readRoomShareInfo(row(ids), 'ABCD2345')).theme, undefined);
});
