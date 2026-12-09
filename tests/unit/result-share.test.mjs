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

// 2026-12-09（本人「共有画面を元に戻して」）：11/30 の上位3つ＋「ほかの方法」をやめ、その前の並びに戻した（結果・主催者の両方）。
const actionsIn = (html) => [...html.matchAll(/data-result-share="([a-z-]+)"/g)].map((match) => match[1]);
test('share buttons are back in the original order with nothing folded away (both screens)', () => {
  const original = ['native', 'copy', 'save', 'x', 'line', 'whatsapp', 'instagram-link', 'instagram'];
  for (const primary of [undefined, RESULT_SHARE_PRIMARY.result, RESULT_SHARE_PRIMARY.invite]) {
    const html = resultShareMarkup({ translate: (value) => value, escape: (value) => value, ...(primary ? { primary } : {}) });
    assert.deepEqual(actionsIn(html), original);
    assert.doesNotMatch(html, /data-result-share-more|data-result-share-primary|ほかの方法/);
    for (const [action, dataAction] of [['save', 'save-result-image'], ['x', 'share-result-x'], ['line', 'share-result-line'], ['instagram', 'share-result-instagram']]) {
      assert.match(html, new RegExp(`data-result-share="${action}"[^>]*data-action="${dataAction}"`));
    }
    assert.equal((html.match(/<details data-result-share-fallback>/g) || []).length, 1);
  }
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
