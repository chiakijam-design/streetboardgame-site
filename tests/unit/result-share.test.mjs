import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { shareResult, whatsappShareUrl, resultSocialUrl, resultShareMarkup, RESULT_SHARE_PRIMARY } from '../../src/platform/resultShare.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { createCatalogTranslator } from '../../src/i18n/catalog-core.js';

const payload = { src: 'data:image/png;base64,aW1hZ2U=', filename: 'result.png', title: 'Result', text: 'Public text\nhttps://example.com/ar/challenge?room=PUBLIC', url: 'https://example.com/ar/challenge?room=PUBLIC' };
const env = (navigatorRef) => ({ navigatorRef, windowRef: { isSecureContext: true }, FileRef: File });
test('desktop capability detection passes image and locale invitation without awaiting other work', async () => {
  let called = false;
  const promise = shareResult(payload, env({ userAgent: 'Desktop', canShare: () => true, share: async (data) => {
    called = true;
    assert.equal(data.url, payload.url);
    assert.equal(data.files[0].name, 'result.png');
    assert.equal(await data.files[0].text(), 'image');
  } }));
  assert.equal(called, true);
  assert.equal(await promise, 'handed-off-image');
});
test('files denied or canShare absent uses link only; combined payload denied preserves link', async () => {
  for (const canShare of [undefined, () => false, (data) => !data.url]) {
    let received;
    assert.equal(await shareResult(payload, env({ canShare, share: async (data) => { received = data; } })), 'handed-off-link');
    assert.equal(received.files, undefined);
    assert.equal(received.url, payload.url);
  }
});
test('cancel and API rejection do not trigger a second share or claim posting success', async () => {
  for (const name of ['AbortError', 'NotAllowedError', 'TypeError', 'InvalidStateError']) {
    let calls = 0;
    const outcome = await shareResult(payload, env({ canShare: () => true, share: async () => { calls++; throw Object.assign(new Error(), { name }); } }));
    assert.equal(outcome, name === 'AbortError' ? 'cancelled' : 'unavailable');
    assert.equal(calls, 1);
  }
});
test('missing secure context/API/activation never invokes the share sheet', async () => {
  let called = false;
  const nav = { share: async () => { called = true; }, userActivation: { isActive: false } };
  assert.equal(await shareResult(payload, env(nav)), 'unavailable');
  assert.equal(await shareResult(payload, { ...env({ ...nav, userActivation: { isActive: true } }), windowRef: { isSecureContext: false } }), 'unavailable');
  assert.equal(await shareResult(payload, env({})), 'unavailable');
  assert.equal(called, false);
});
test('WhatsApp uses official text URL with complete Unicode invitation, no attachment parameter', () => {
  const text = '結果 & friends? 🌍\n' + payload.url;
  const url = new URL(whatsappShareUrl(text));
  assert.equal(url.origin + url.pathname, 'https://wa.me/');
  assert.equal(url.searchParams.get('text'), text);
  assert.equal([...url.searchParams].length, 1);
});
test('SNS helpers request HTTPS web intents without guessing installed apps', () => {
  for (const action of ['x', 'line', 'whatsapp']) {
    const url = new URL(resultSocialUrl(action, payload.text));
    assert.equal(url.protocol, 'https:');
    assert.ok(decodeURIComponent(url.href).includes(payload.url));
  }
  assert.throws(() => resultSocialUrl('unknown', payload.text));
});
test('all 34 locales include natural share controls and attachment guidance', async () => {
  const root = new URL('../../', import.meta.url);
  const corpus = JSON.parse(await readFile(new URL('data/translation-corpus.json', root)));
  const supplement = JSON.parse(await readFile(new URL('data/translation-supplement-public-html.json', root)));
  const source = JSON.parse(await readFile(new URL('data/result-share-translations.json', root)));
  for (const locale of TARGET_LOCALES) {
    const translate = locale === 'ja' ? (value) => value : createCatalogTranslator([...corpus.entries, ...supplement.entries], JSON.parse(await readFile(new URL(`src/i18n/catalogs/${locale}.json`, root))).messages, { aliases: corpus.aliases }).translate;
    const html = resultShareMarkup({ locale, translate, escape: (value) => value });
    for (const message of source.sources.slice(0, 5)) {
      if (locale !== 'ja') assert.notEqual(translate(message), message, locale);
      assert.ok(html.includes(translate(message)), locale);
    }
    for (const action of ['native', 'copy', 'save', 'x', 'line', 'whatsapp', 'instagram-link', 'instagram']) assert.ok(html.includes(`data-result-share="${action}"`), locale);
  }
});

test('all locales distinguish Instagram link copy from image preparation without direct posting URLs', async()=>{
 const { SHARE_CARD_COPY, shareCardCopy } = await import('../../src/platform/shareCardCopy.js');
 assert.deepEqual(Object.keys(SHARE_CARD_COPY).sort(), [...TARGET_LOCALES].sort());
 for(const locale of TARGET_LOCALES){
  const copy=shareCardCopy(locale);assert.ok(Object.values(copy).every(v=>v.trim()));
  if(locale!=='ja')assert.doesNotMatch(Object.values(copy).join(''),/[ぁ-んァ-ン]/);
  const html=resultShareMarkup({locale,translate:v=>v,escape:v=>v});
  assert.ok(html.includes('data-result-share="instagram-link"'));
  assert.ok(html.includes('data-result-share="instagram"'));
  assert.ok(html.replace(/<[^>]+>/g,'').includes(copy.imageSummary));
  assert.doesNotMatch(html,/instagram\.com|投稿済み/);
  assert.throws(()=>resultSocialUrl('instagram-link','private'),/unsupported-share-action/);
 }
});

// 2026-11-30：上位3つを大きく並べ、残りは閉じた「ほかの方法」に入れる（どのボタンも DOM に残す）。
const actionsIn = (html) => [...html.matchAll(/data-result-share="([a-z-]+)"/g)].map((match) => match[1]);
const between = (html, start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
test('the top three share buttons come first and the rest stay in a closed "more ways" panel', () => {
  assert.deepEqual(RESULT_SHARE_PRIMARY.result, ['native', 'line', 'save']);
  assert.deepEqual(RESULT_SHARE_PRIMARY.invite, ['line', 'copy', 'native']);
  const all = ['native', 'copy', 'save', 'x', 'line', 'whatsapp', 'instagram-link', 'instagram'];
  for (const [screen, primary, rest] of [
    ['default', undefined, ['copy', 'x', 'whatsapp', 'instagram-link', 'instagram']],
    ['result', RESULT_SHARE_PRIMARY.result, ['copy', 'x', 'whatsapp', 'instagram-link', 'instagram']],
    ['invite', RESULT_SHARE_PRIMARY.invite, ['save', 'x', 'whatsapp', 'instagram-link', 'instagram']],
  ]) {
    const html = resultShareMarkup({ translate: (value) => value, escape: (value) => value, ...(primary ? { primary } : {}) });
    assert.deepEqual([...actionsIn(html)].sort(), [...all].sort(), screen);
    assert.deepEqual(actionsIn(between(html, '<div data-result-share-primary>', '<details data-result-share-more>')), primary || RESULT_SHARE_PRIMARY.result, screen);
    const more = between(html, '<details data-result-share-more>', '</details>');
    assert.match(more, /^<details data-result-share-more><summary>ほかの方法<\/summary>/, screen);
    assert.deepEqual(actionsIn(more), rest, screen);
    assert.doesNotMatch(more, /\sopen/, screen);
    // The click behaviour and measurement hooks stay on the same buttons.
    for (const [action, dataAction] of [['save', 'save-result-image'], ['x', 'share-result-x'], ['line', 'share-result-line'], ['instagram', 'share-result-instagram']]) {
      assert.match(html, new RegExp(`data-result-share="${action}"[^>]*data-action="${dataAction}"`), screen);
    }
    assert.equal((html.match(/<details data-result-share-fallback>/g) || []).length, 1, screen);
  }
});
test('the "more ways" heading is translated in every locale', async () => {
  const root = new URL('../../', import.meta.url);
  const corpus = JSON.parse(await readFile(new URL('data/translation-corpus.json', root)));
  const supplement = JSON.parse(await readFile(new URL('data/translation-supplement-public-html.json', root)));
  const seen = new Set();
  for (const locale of TARGET_LOCALES.filter((value) => value !== 'ja')) {
    const { translate } = createCatalogTranslator([...corpus.entries, ...supplement.entries], JSON.parse(await readFile(new URL(`src/i18n/catalogs/${locale}.json`, root))).messages, { aliases: corpus.aliases });
    const heading = translate('ほかの方法');
    assert.ok(heading.trim() && heading !== 'ほかの方法', locale);
    assert.doesNotMatch(heading, /[ぁ-んァ-ン]/, locale);
    assert.ok(resultShareMarkup({ locale, translate, escape: (value) => value }).includes(`<summary>${heading}</summary>`), locale);
    seen.add(locale);
  }
  assert.equal(seen.size, TARGET_LOCALES.length - 1);
});

// 2026-11-30：参加URLの見出しは「 · 」の区切りでだけ改行できる部品に分ける（文字は今までと同じ）。
test('the join-link heading is split only at the separators and reads the same as before', async () => {
  const { shareCardCopy } = await import('../../src/platform/shareCardCopy.js');
  for (const locale of TARGET_LOCALES) {
    const copy = shareCardCopy(locale);
    const html = resultShareMarkup({ locale, translate: (value) => value, escape: (value) => value });
    const summary = html.match(/<details data-result-share-fallback><summary>(.*?)<\/summary>/)[1];
    const parts = [...summary.matchAll(/<span class="share-summary-part">(.*?)<\/span>/g)].map((match) => match[1]);
    assert.deepEqual(parts, ['参加URL', ...copy.imageSummary.split(' · ')].map((part, index, all) => part + (index < all.length - 1 ? ' ·' : '')), locale);
    assert.equal(summary.replace(/<[^>]+>/g, ''), `参加URL · ${copy.imageSummary}`, locale);
    assert.ok(parts.every((part) => !part.startsWith('·')), locale);
  }
});
