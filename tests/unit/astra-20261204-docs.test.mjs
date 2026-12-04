// 2026-12-04（Astra 見直し19〜24・27）：文書と運営の画面の説明が、今のコードと合っていること。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migratedD1 } from '../helpers/golden.mjs';
import { PV_NOTICE_START_UTC, PV_ALL_REGIONS_START_UTC } from '../../src/analytics/pv-regions.js';
import { GOOGLE_ANALYTICS_COUNTRIES, japanGA4Mode } from '../../src/analytics/jp-ga4-policy.js';
import { GOOGLE_NO_CONSENT_COUNTRIES } from '../../src/analytics/passive-policy.js';
import { CHALLENGE_CREATE_LIMIT } from '../../src/challenge/rate-limit.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('19：管理ログインの期限（15分・信頼した端末は14日）と「この端末の認証を解除」を、両方の資料に書いている', () => {
  const auth = read('src/admin/auth.js');
  assert.match(auth, /ADMIN_SESSION_TTL_MS = 15 \* 60 \* 1000/);
  assert.match(auth, /ADMIN_TRUSTED_SESSION_TTL_MS = 14 \* 24 \* 60 \* 60 \* 1000/);
  for (const doc of ['docs/PRIVACY_OPERATIONS.md', 'DEPLOY_CLOUDFLARE.md']) {
    const text = read(doc);
    assert.match(text, /15分/, doc);
    assert.match(text, /14日間/, doc);
    assert.match(text, /この端末の認証を解除/, doc);
  }
  assert.equal(read('DEPLOY_CLOUDFLARE.md').includes('signed 15-minute two-factor session'), false);
});

test('20：事故対応の手順は、終わった LIVE の操作ではなく、今実行できる手段を書いている', () => {
  const text = read('docs/PRIVACY_INCIDENT_RESPONSE.md');
  assert.equal(/maintenance|運営コンソールから再発行|Stripe、Google|決済ID/.test(text), false);
  assert.match(text, /この端末の認証を解除/);
  assert.match(text, /まだ仕組みがない手段/);
  assert.match(text, /判断する人/);
});

test('21：海外の計測の資料は、先頭に今の仕様（同意の画面なし・開始日）を書いている', () => {
  const jst = (iso) => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10);
  assert.equal(jst(PV_NOTICE_START_UTC), '2026-11-07');
  assert.equal(jst(PV_ALL_REGIONS_START_UTC), '2026-11-22');
  for (const doc of ['docs/GLOBAL_PV_MEASUREMENT.md', 'docs/REGIONAL_PV_POLICY.md']) {
    const text = read(doc);
    assert.ok(text.startsWith('# 今の仕様（2026-12-04 時点・ここが正）'), doc);
    assert.match(text, /2026-11-07 00:00/, doc);
    assert.match(text, /2026-11-22 00:00/, doc);
    assert.match(text, /# 当時の記録/, doc);
  }
});

test('22：部屋作成の上限は、資料と実装が同じ（1分30回・表は rate_limits）', () => {
  const text = read('docs/play-daily-actions.md');
  assert.equal(CHALLENGE_CREATE_LIMIT, 30);
  assert.match(text, /固定1分30回まで/);
  assert.match(text, /31回目以降は429/);
  assert.equal(/1分60回|61回目|既存D1 `live_rate_limits`/.test(text), false);
});

test('23：Google Analytics・Clarity を動かす国は1か所で決め、判定とテストがそこを読む', () => {
  assert.deepEqual(GOOGLE_ANALYTICS_COUNTRIES, ['JP']);
  assert.equal(GOOGLE_NO_CONSENT_COUNTRIES, GOOGLE_ANALYTICS_COUNTRIES);
  assert.equal(japanGA4Mode({ country: 'JP' }), 'jp-basic');
  assert.equal(japanGA4Mode({ country: 'US' }), 'off');
  assert.match(read('_worker.js'), /GOOGLE_ANALYTICS_COUNTRIES\.includes\(request\.cf\?\.country\)/);
  assert.match(read('AGENTS.md'), /`src\/analytics\/jp-ga4-policy\.js` の GOOGLE_ANALYTICS_COUNTRIES/);
});

test('24：月次の集計の SQL は、今の全部の移行を入れた空の DB で最後まで通る', () => {
  const { sqlite } = migratedD1();
  const statements = read('tools/query-play-daily.sql')
    .split('\n').filter((line) => !/^\s*--/.test(line)).join('\n')
    .split(';').map((part) => part.trim()).filter(Boolean);
  assert.ok(statements.length >= 6);
  for (const statement of statements) assert.doesNotThrow(() => sqlite.prepare(statement).all(), statement.slice(0, 60));
  assert.equal(read('tools/query-play-daily.sql').includes('play_daily_live_streams'), false);
});

test('27：運営の画面の認証の説明は、終わった LIVE の運営コンソールを指さない', () => {
  const html = read('question_ops.html');
  assert.equal(html.includes('LIVE運営コンソールと同じ'), false);
  assert.match(html, /このパソコンを信頼すると14日間/);
  assert.match(html, /ふつうは15分で切れます/);
  // 2026-12-05 本人：見出しの下の説明は「わたし理解度診断のお題を管理します」（通常版・LIVE版の言い方は使わない）
  assert.equal(html.includes('通常版・LIVE版'), false);
  assert.match(html, /わたし理解度診断のお題を管理します。/);
});
