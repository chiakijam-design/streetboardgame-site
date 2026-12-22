// 2026-12-22（見直し B2・③1〜③3・③17）：訳があるのに日本語のまま出る文、一部だけの訳、人数の行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runtimeCatalogEntries, unescapeScriptText } from '../../src/i18n/runtime-catalog.js';
import { createCatalogTranslator } from '../../src/i18n/catalog-core.js';
import { collectProtectedUserCopy } from '../../src/i18n/canvas-copy.js';
import { participantCountMarkup, PARTICIPANT_COUNT_LABELS } from '../../src/i18n/participant-count-copy.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { challengeGameSources } from '../helpers/challenge-game-source.mjs';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const others = TARGET_LOCALES.filter((locale) => locale !== 'ja');
const shipped = (locale) => {
  const name = readdirSync(new URL('../../locale-assets/', import.meta.url)).find((file) => new RegExp(`^${locale}-[a-f0-9]{12}\\.js$`).test(file));
  return JSON.parse(read(`locale-assets/${name}`).replace(/^window\.__WATACHAN_I18N__=/, '').replace(/;\s*$/, ''));
};
const corpus = JSON.parse(read('data/translation-corpus.json'));

test('B2：「日本語→英語」の対応で訳す文は、英語の文が部品になくても訳を配る', () => {
  const entries = [{ id: 'a', source: "Everyone's answers" }, { id: 'b', source: 'Unused pivot' }];
  const kept = runtimeCatalogEntries(entries, "x('みんなの答え')", { 'みんなの答え': "Everyone's answers", '使わない文': 'Unused pivot' });
  assert.deepEqual(kept.map((entry) => entry.id), ['a']);
  assert.equal(unescapeScriptText('Caf\\xE9 latte'), 'Café latte');
});

test('B2：クイズの画面にある「対応つきの文」は、33言語とも配る訳の中で日本語のまま残らない', () => {
  const sources = challengeGameSources().map(([, text]) => text).join('\n');
  const used = Object.keys(corpus.aliases).filter((source) => /[ぁ-んァ-ヶ]/.test(source) && sources.includes(source));
  assert.ok(used.length > 100, `見ている文が少なすぎる：${used.length}`);
  for (const locale of others) {
    const data = shipped(locale);
    const { translate } = createCatalogTranslator(data.entries, data.catalog.messages, { aliases: data.aliases });
    assert.deepEqual(used.filter((source) => /[ぁ-ん]/.test(translate(source))), [], locale);
  }
});

test('③3：訳のデータと配るデータがずれない（組み立てで毎回作り直す）', () => {
  assert.match(read('tools/build-js.mjs'), /build-translation-assets\.mjs/);
  for (const locale of others) {
    assert.deepEqual(JSON.parse(read(`locale-assets/${locale}.json`)).catalog, JSON.parse(read(`src/i18n/catalogs/${locale}.json`)), locale);
  }
});

test('③1：訳が一部にしかないお題は、全部を書いた人の文のまま出す', () => {
  const known = new Set(['ゲーム', '朝型', '早起き', '夜型', '半々', '日による', '昼']);
  const has = (text) => known.has(text);
  const partly = { id: 'HLD073', title: 'こっそり練習したいのは', choices: ['歌', 'ダンス', '料理', 'ゲーム', '話し方'] };
  const whole = { id: 'Q001', title: '朝型', choices: ['早起き', '夜型', '半々', '日による', '昼'] };
  assert.deepEqual(collectProtectedUserCopy({ cards: [whole] }, [], has), []);
  assert.deepEqual(collectProtectedUserCopy({ cards: [partly] }, [], has), [partly.title, ...partly.choices]);
});

test('③2：回答した人数の行は、1人でも形がくずれず、33言語とも日本語が残らない', () => {
  assert.equal(participantCountMarkup('ja', { completed: 1, joined: 2, limit: 50 }), '<b>1</b>人回答済み ／ <b>2</b>人参加 ／ 上限50人');
  assert.equal(participantCountMarkup('en', { completed: 1, joined: 1, limit: 50 }).split(/<[^<>]*>/).join(''), 'Answered: 1 / Joined: 1 / Limit: 50');
  assert.deepEqual(Object.keys(PARTICIPANT_COUNT_LABELS).sort(), [...others].sort());
  for (const locale of others) assert.doesNotMatch(participantCountMarkup(locale, { completed: 1, limit: 50 }), /[ぁ-ん人]/, locale);
});

test('数の文の訳は数字だけに当てる（名前の「出す人」を変えない）', () => {
  const { translate } = createCatalogTranslator([{ id: 'n', source: '{0}人' }], { n: '{0} people' });
  assert.equal(translate('12人'), '12 people');
  assert.equal(translate('King of 出す人'), 'King of 出す人');
});
