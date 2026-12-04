// 2026-12-04（Astra 見直し06・25）
// 06：お題の投稿・通報の回数の上限が、同時に受け付けてもずれない／保存に失敗した分は枠を使わないこと。
// 25：投稿・選択・通報で、同じ送り元から共通の固定の値ができないこと（用途ごとの鍵つきの値）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleQuestionApi } from '../../src/questions/api.js';
import { migratedD1 } from '../helpers/golden.mjs';
import * as reportLimits from '../../src/db/question-report-rate-limits.js';
import * as submissionLimits from '../../src/db/question-submission-limits.js';

const ORIGIN = 'https://www.streetboardgame.com';
const SECRET = 'astra-test-session-secret-which-is-longer-than-32';
const IP = '192.0.2.44';

function post(path, body, ip = IP) {
  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });
}
const question = (index) => ({ title: `テストのお題その${index}は何ですか`, choices: ['あ', 'い', 'う', 'え', 'お'] });

// 読み取りと確保のあいだに、もう1つの受付が割り込む場面を必ず作る（2つの受付がそろうまで、枠の読み取りを待たせる）。
function racingDb(db) {
  const waiting = [];
  return {
    ...db,
    batch: db.batch,
    prepare(sql) {
      const statement = db.prepare(sql);
      if (!/SELECT question_count FROM question_submission_limits/.test(sql)) return statement;
      const first = statement.first.bind(statement);
      statement.first = async (...args) => {
        const row = await first(...args);
        await new Promise((resolve) => {
          waiting.push(resolve);
          if (waiting.length >= 2) waiting.splice(0).forEach((release) => release());
          else setTimeout(() => waiting.splice(0).forEach((release) => release()), 50);
        });
        return row;
      };
      return statement;
    },
  };
}

test('06：1日の残りが3問のとき、3問ずつ2つ同時に送っても、通るのは1つだけ', async () => {
  const { sqlite, db } = migratedD1();
  const env = { REMOTE_DB: db, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const send = (count, offset, target = env) => handleQuestionApi(post('/api/questions/submissions', { consent: true, sourceMode: 'challenge', questions: Array.from({ length: count }, (_, i) => question(offset + i)) }), target, '/api/questions/submissions');
  assert.equal((await send(10, 0)).status, 201);
  assert.equal((await send(7, 10)).status, 201);
  const racing = { ...env, REMOTE_DB: racingDb(db) };
  const statuses = (await Promise.all([send(3, 20, racing), send(3, 30, racing)])).map((response) => response.status).sort();
  assert.deepEqual(statuses, [201, 429]);
  assert.equal(sqlite.prepare('SELECT SUM(question_count) n FROM question_submission_limits').get().n, 20);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM question_submissions').get().n, 20);
});

test('06：お題の保存に失敗したら、その分は1日の枠に数えない', async () => {
  const { sqlite, db } = migratedD1();
  // お題の本体を書く一括だけを失敗させる（表の準備の一括は通す）
  const failing = {
    ...db,
    prepare(sql) { const statement = db.prepare(sql); statement.sqlText = sql; return statement; },
    async batch(statements) {
      if (statements.some((statement) => /INSERT INTO question_submissions/.test(statement.sqlText || ''))) throw new Error('D1_ERROR: write failed');
      return db.batch(statements);
    },
  };
  const env = { REMOTE_DB: failing, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const response = await handleQuestionApi(post('/api/questions/submissions', { consent: true, sourceMode: 'challenge', questions: [question(1), question(2)] }), env, '/api/questions/submissions');
  assert.equal(response.status, 500);
  assert.equal(Number(sqlite.prepare('SELECT COUNT(*) n FROM question_submissions').get().n), 0);
  assert.equal(Number(sqlite.prepare('SELECT COALESCE(SUM(question_count), 0) n FROM question_submission_limits').get().n), 0);
});

test('06：枠の確保は1つの文で、上限を超える確保は0行になる（同時に来ても超えない）', async () => {
  const { sqlite, db } = migratedD1();
  const results = await Promise.all(Array.from({ length: 8 }, () => reportLimits.claimQuestionReportRateLimit(db, 'w:x', 0, 10, 5)));
  assert.equal(results.filter((result) => result.meta.changes === 1).length, 5);
  assert.equal(sqlite.prepare("SELECT report_count n FROM question_report_rate_limits WHERE rate_key = 'w:x'").get().n, 5);
  assert.equal((await submissionLimits.claimQuestionSubmissionLimit(db, 'd:x', 18, 10, 20)).meta.changes, 1);
  assert.equal((await submissionLimits.claimQuestionSubmissionLimit(db, 'd:x', 3, 10, 20)).meta.changes, 0);
  assert.equal((await submissionLimits.claimQuestionSubmissionLimit(db, 'd:x', 2, 10, 20)).meta.changes, 1);
  assert.equal((await submissionLimits.claimQuestionSubmissionLimit(db, 'd:y', 21, 10, 20)).meta.changes, 0);
});

test('25：投稿・選択・通報の回数で、同じ送り元の値が用途をまたいで同じにならない', async () => {
  const { sqlite, db } = migratedD1();
  const env = { REMOTE_DB: db, LIVE_ADMIN_SESSION_SECRET: SECRET };
  assert.equal((await handleQuestionApi(post('/api/questions/submissions', { consent: true, sourceMode: 'challenge', questions: [question(1)] }), env, '/api/questions/submissions')).status, 201);
  const session = await (await handleQuestionApi(post('/api/questions/selection-session', { deviceId: 'device-abcdefghijklmnop' }), env, '/api/questions/selection-session')).json();
  assert.ok(session.sessionToken);
  const recorded = await handleQuestionApi(post('/api/questions/selection-events', { sessionToken: session.sessionToken, questionId: 'Q001', mode: 'challenge', event: 'shown' }), env, '/api/questions/selection-events');
  assert.equal(recorded.status, 200);
  const submitHash = sqlite.prepare('SELECT ip_hash h FROM question_submissions').get().h;
  const selectionHash = sqlite.prepare('SELECT ip_hash h FROM question_selection_events').get().h;
  const limitKey = sqlite.prepare('SELECT rate_key k FROM question_submission_limits').get().k;
  assert.notEqual(submitHash, selectionHash);
  assert.equal(limitKey.endsWith(submitHash), true, '1日の枠は、その日の投稿の値で数える');
  // 秘密の鍵が変われば値も変わる（公開のコードの決まった文字だけでは作れない）
  const other = migratedD1();
  await handleQuestionApi(post('/api/questions/submissions', { consent: true, sourceMode: 'challenge', questions: [question(1)] }), { REMOTE_DB: other.db, LIVE_ADMIN_SESSION_SECRET: `${SECRET}-other` }, '/api/questions/submissions');
  assert.notEqual(other.sqlite.prepare('SELECT ip_hash h FROM question_submissions').get().h, submitHash);
});

test('25：切りかえ前の値で運営が付けた通報の制限は、切りかえ後も効く', async () => {
  const { createHash } = await import('node:crypto');
  const { sqlite, db } = migratedD1();
  const env = { REMOTE_DB: db, LIVE_ADMIN_SESSION_SECRET: SECRET };
  const questionId = sqlite.prepare("SELECT question_id id FROM question_catalog WHERE source_kind = 'custom' LIMIT 1").get()?.id;
  if (!questionId) {
    sqlite.prepare("INSERT INTO question_catalog (question_id, source_kind, status, title, choices_json, created_at, updated_at) VALUES ('USRTEST1', 'custom', 'approved', 't', '[]', 0, 0)").run();
  }
  const target = questionId || 'USRTEST1';
  const legacy = createHash('sha256').update(`question-submit:${IP}`).digest('hex');
  sqlite.prepare('INSERT INTO question_reporter_restrictions (reporter_hash, reason, created_at, expires_at, revoked_at) VALUES (?, ?, ?, NULL, NULL)').run(legacy, 'test', Date.now());
  const response = await handleQuestionApi(post(`/api/questions/catalog/${target}/report`, { reason: 'other' }), env, `/api/questions/catalog/${target}/report`);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'question-reporter-restricted');
  const otherIp = await handleQuestionApi(post(`/api/questions/catalog/${target}/report`, { reason: 'other' }, '198.51.100.7'), env, `/api/questions/catalog/${target}/report`);
  assert.equal(otherIp.status, 200);
});
