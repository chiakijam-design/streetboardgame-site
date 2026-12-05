// 2026-12-05（本人 OK）：F1 の相談の答えの直し（フッターの読みもの・作成画面の掲載の説明）を確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { FOOTER_GUIDE_LINKS, localizeFooterGuideHtml } from '../../src/i18n/footer-guide-link.js';
import { GENERAL_CONSENT_COPY_LOCALES, GENERAL_CONSENT_JA_PHRASES, generalConsentHtml, jaPhraseHtml } from '../../src/i18n/question-consent-copy.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const link = '<a href="/guide/" data-footer-guide="" data-native-copy="" style="color:#FFFFFF">読みもの</a>';

test('共通のフッターの読みものは、記事のある4言語だけに出す（ほかの言語は隠して文字も空）', () => {
  assert.deepEqual(Object.keys(FOOTER_GUIDE_LINKS).sort(), ['en', 'es', 'ja', 'pt']);
  assert.match(localizeFooterGuideHtml(link, 'en'), /<a href="\/en\/guide\/"[^>]*>Guides<\/a>/);
  assert.match(localizeFooterGuideHtml(link, 'pt'), /<a href="\/pt\/guide\/"[^>]*>Guias<\/a>/);
  for (const locale of TARGET_LOCALES.filter((value) => !FOOTER_GUIDE_LINKS[value])) {
    assert.match(localizeFooterGuideHtml(link, locale), /hidden aria-hidden="true"><\/a>$/, locale);
  }
  assert.match(read('prototype_app.jsx'), /\['読みもの', '\/guide\/', true\]/);
  // 前もって作った言語のページ：fr は隠れ、es は Guías
  const pages = readdirSync(new URL('../../locale-pages/', import.meta.url));
  const fr = read(`locale-pages/${pages.find((name) => /^fr-about-/.test(name))}`);
  const es = read(`locale-pages/${pages.find((name) => /^es-about-/.test(name))}`);
  assert.match(fr, /data-footer-guide[^>]*hidden aria-hidden="true"><\/a>/);
  assert.match(es, /<a href="\/es\/guide\/"[^>]*data-footer-guide[^>]*>Guías<\/a>/);
});

test('作成画面の掲載の説明は短く、日本語は句ごとに区切って句の中で改行しない', () => {
  assert.deepEqual([...GENERAL_CONSENT_COPY_LOCALES].sort(), [...TARGET_LOCALES].sort());
  assert.ok(GENERAL_CONSENT_JA_PHRASES.every((phrase) => phrase.length <= 13), '句は13文字まで');
  assert.equal(GENERAL_CONSENT_JA_PHRASES[0], '初期状態はONです。');
  assert.equal((generalConsentHtml('ja').match(/display:inline-block/g) || []).length, GENERAL_CONSENT_JA_PHRASES.length);
  assert.doesNotMatch(generalConsentHtml('en'), /<span/);
  assert.match(jaPhraseHtml('ja', '性的内容、いじめ、容姿攻撃、差別表現は審査対象です。'), /<span style="display:inline-block">審査対象です。<\/span>$/);
  assert.equal(jaPhraseHtml('fr', 'このクイズを友達や他の人も使えるようにする'), 'このクイズを友達や他の人も使えるようにする');
  assert.match(read('AGENTS.md'), /共通のフッター（トップ・遊び方・About・製品版）の「読みもの」リンクは、記事がある4言語/);
});
