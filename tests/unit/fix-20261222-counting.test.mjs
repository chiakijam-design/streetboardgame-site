// 2026-12-22（見直し B4）：知らない印が付いた住所でも、人の訪問を1回と数える。知らない値は送らない。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../analytics.js', import.meta.url), 'utf8');

function visit(address) {
  const url = new URL(address, 'https://www.streetboardgame.com');
  const values = new Map();
  const scripts = [];
  const windowObject = {
    __WATACHAN_GOOGLE_ANALYTICS_POLICY__: 'jp-basic', navigator: {},
    location: { href: url.href, hostname: url.hostname, origin: url.origin, pathname: url.pathname },
    localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) },
    history: { state: null, replaceState() {} }, addEventListener() {},
  };
  const documentObject = { readyState: 'complete', referrer: '', head: { appendChild: (node) => scripts.push(node) },
    createElement: () => ({ addEventListener() {}, setAttribute() {} }), addEventListener() {} };
  vm.runInNewContext(source, { window: windowObject, document: documentObject, URL, Date, encodeURIComponent });
  const queue = windowObject.ga4EventLayer || [];
  return {
    views: queue.filter((item) => item[0] === 'event' && item[1] === 'page_view').length,
    config: queue.find((item) => item[0] === 'config')?.[2] || {},
    sent: JSON.stringify(queue),
    clarity: scripts.some((script) => /clarity/.test(script.src)),
  };
}

test('AI・ブログ・SNS の印で来た人を1回と数え、どこから来たかも残す', () => {
  for (const name of ['chatgpt.com', 'perplexity', 'hatena', 'livedoor', 'ig']) {
    const result = visit(`/?utm_source=${name}`);
    assert.equal(result.views, 1, name);
    assert.equal(result.config.campaign_source, name);
  }
});

test('知らない印は捨てて数える。値は送らず、住所を丸ごと残す Clarity は始めない', () => {
  for (const search of ['?utm_source=UNKNOWN_MARK', '?mibextid=UNKNOWN_MARK', '?_gl=UNKNOWN_MARK', '?ref=UNKNOWN_MARK',
    '?q=UNKNOWN_MARK', '?utm_campaign=UNKNOWN MARK あ', '?utm_medium=UNKNOWN_MARK', '?pack=UNKNOWN MARK']) {
    const result = visit(`/${search}`);
    assert.equal(result.views, 1, search);
    assert.doesNotMatch(result.sent, /UNKNOWN/, search);
    assert.equal(result.clarity, false, search);
  }
  const mixed = visit('/challenge?room=ABCD2345&utm_source=line&utm_medium=social&fbclid=UNKNOWN&x=UNKNOWN');
  assert.equal(mixed.views, 1);
  assert.equal(mixed.config.campaign_source, 'line');
  assert.doesNotMatch(mixed.sent, /UNKNOWN|ABCD2345/);
});

test('鍵らしい値・形の違う部屋の番号は、今までどおり計測を始めない', () => {
  const key = 'a1'.repeat(24);
  for (const address of [`/?x=${key}`, `/?${key}=1`, '/about?token=FAKE', '/?next=%2Fchallenge%3Fmanage%3DFAKE', '/challenge?room=abc', '/challenge?share=FAKE', '/challenge/manage?room=ABCD2345']) {
    assert.equal(visit(address).views, 0, address);
  }
});
