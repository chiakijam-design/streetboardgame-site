// 2026-12-22（見直し ③4・③5・③24・③25）：読みやすさ・改行・結果画像の QR と短いクイズの文。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shortQuizImageMessage, SHORT_QUIZ_IMAGE_COPY } from '../../src/i18n/short-quiz-image-copy.js';
import { CHALLENGE_CONVERSATION_COPY } from '../../src/i18n/challenge-copy.js';
import { jaPhraseHtml, jaPhraseLabel } from '../../src/i18n/question-consent-copy.js';
import { resultQrRedirect } from '../../src/worker/redirects.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('③25：短いクイズの結果画像の文は34言語にあり、日英は4行、点数を言わない', () => {
  assert.deepEqual(Object.keys(SHORT_QUIZ_IMAGE_COPY).sort(), Object.keys(CHALLENGE_CONVERSATION_COPY).sort());
  for (const locale of Object.keys(SHORT_QUIZ_IMAGE_COPY)) {
    const message = shortQuizImageMessage(locale);
    assert.ok(message.includes(CHALLENGE_CONVERSATION_COPY[locale]), locale);
    assert.doesNotMatch(message, /[0-9]|undefined|\\n/, locale);
    if (locale !== 'ja') assert.doesNotMatch(message, /[ぁ-ん]/, locale);
  }
  for (const locale of ['ja', 'en']) assert.equal(shortQuizImageMessage(locale).split('\n').length, 4);
  for (const line of shortQuizImageMessage('ja').split('\n')) assert.ok([...line].length <= 20, line);
});

test('③24：結果画像の QR は短い住所で、今までと同じ印を付けて参加のページへ送る', () => {
  const go = (path, method = 'GET') => {
    const url = new URL('https://www.streetboardgame.com' + path);
    return resultQrRedirect(new Request(url, { method }), url, url.pathname.replace(/\/+$/, ''));
  };
  const ja = go('/q/ABCD2345');
  assert.equal(ja.status, 302);
  assert.equal(ja.headers.get('location'), 'https://www.streetboardgame.com/challenge?room=ABCD2345&utm_source=share&utm_medium=qr&utm_campaign=result_image');
  assert.match(ja.headers.get('x-robots-tag'), /noindex/);
  assert.equal(go('/zh-Hans/q/ABCD2345').headers.get('location').split('?')[0], 'https://www.streetboardgame.com/zh-Hans/challenge');
  assert.match(go('/en/q/ABCD2345?analytics=exclude&x=1').headers.get('location'), /&analytics=exclude$/);
  for (const path of ['/q/ABC', '/q/ABCD2345/x', '/xx/q/ABCD2345', '/q/ABCD-345', '/quiz/ABCD2345']) assert.equal(go(path), undefined, path);
  assert.equal(go('/q/ABCD2345', 'POST'), undefined);
  const image = read('src/challenge-game/result-image.js');
  assert.match(image, /languagePrefix\}\/q\/\$\{encodeURIComponent\(result\.code/);
  assert.ok(Number(/RESULT_QR_SIZE = (\d+)/.exec(image)[1]) >= 180);
});

test('③4：ピンクや水色の上の注意の文は、読める濃さ（4.5対1以上）', () => {
  const light = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  const color = /\.challenge-note-on-color\{color:(#[0-9a-f]{6})\}/.exec(read('challenge.html'))[1];
  for (const background of ['#ec4683', '#55c9dd']) assert.ok(ratio(color, background) >= 4.5, background);
  assert.match(read('src/challenge-game/views/result.js'), /challenge-note-on-color">画像はこの端末内で/);
  assert.match(read('src/challenge-game/views/question.js'), /challenge-note-on-color challenge-centered">ここまでの回答は/);
});

test('③5：見出しは日本語だけ句ごとに区切り、出題者名はそのまま逃がす', () => {
  assert.equal(jaPhraseHtml('ja', 'この結果、友達に伝えよう').split('inline-block').length, 3);
  assert.equal(jaPhraseHtml('en', 'この結果、友達に伝えよう'), 'この結果、友達に伝えよう');
  assert.match(jaPhraseHtml('ja', '<b>さんからの挑戦'), /&lt;b&gt;<\/span><span[^>]*>さんからの挑戦/);
  assert.equal(jaPhraseLabel('ja', 'た"ろうさんからの挑戦'), ' aria-label="た&quot;ろうさんからの挑戦"');
  assert.equal(jaPhraseLabel('en', 'この結果、友達に伝えよう') + jaPhraseLabel('ja', 'ほかの題'), '');
  const css = read('accessibility.css');
  assert.match(css, /html\[lang="ja"\] body \{\s*word-break: auto-phrase;/);
  assert.match(css, /text-wrap: balance;/);
});
