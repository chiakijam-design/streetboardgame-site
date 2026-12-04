// 2026-12-04（Astra 見直し07）：お題の採用は、同じ候補について公開1件・審査済みの記録1つにまとまること。
// 途中の一時障害・再送・別のタブからの操作でも、公開が2件にならず、「公開されたのに未審査」も残らない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleQuestionApi } from '../../src/questions/api.js';
import { createAdminSession, generateAdminTotp } from '../../src/admin/auth.js';
import { migratedD1 } from '../helpers/golden.mjs';

const ORIGIN = 'https://www.streetboardgame.com';
const SECRETS = {
  LIVE_ADMIN_TOKEN: 'astra-admin-token-which-is-longer-than-thirty-two',
  LIVE_ADMIN_TOTP_SECRET: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  LIVE_ADMIN_SESSION_SECRET: 'astra-session-secret-which-is-longer-than-thirty-two',
};

async function setup(dbWrapper = (db) => db) {
  const { sqlite, db } = migratedD1();
  const env = { REMOTE_DB: dbWrapper(db), ...SECRETS };
  const call = async (method, path, body, headers = {}) => {
    const init = { method, headers: { 'cf-connecting-ip': '203.0.113.20', 'content-type': 'application/json', ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const response = await handleQuestionApi(new Request(ORIGIN + path, init), env, path);
    return { status: response.status, json: await response.json().catch(() => null) };
  };
  const submitted = await call('POST', '/api/questions/submissions', { consent: true, sourceMode: 'challenge', questions: [{ title: '採用の試しのお題はどれですか', choices: ['一', '二', '三', '四', '五'] }] }, { origin: ORIGIN });
  assert.equal(submitted.status, 201);
  const otp = await generateAdminTotp(SECRETS.LIVE_ADMIN_TOTP_SECRET, Date.now());
  const login = await createAdminSession(new Request(`${ORIGIN}/api/questions/admin/session`, {
    method: 'POST', headers: { 'x-live-admin-token': SECRETS.LIVE_ADMIN_TOKEN, 'x-live-admin-otp': otp },
  }), env, Date.now());
  const admin = { cookie: String(login.cookie).split(';', 1)[0], 'x-admin-csrf': login.csrfToken, origin: ORIGIN };
  const submissionId = submitted.json.submissionIds[0];
  const review = (decision) => call('POST', `/api/questions/admin/submissions/${submissionId}/review`, { decision }, admin);
  const published = () => Number(sqlite.prepare("SELECT COUNT(*) n FROM question_catalog WHERE source_kind = 'custom' AND title = '採用の試しのお題はどれですか'").get().n);
  const status = () => sqlite.prepare('SELECT status, catalog_id FROM question_submissions WHERE submission_id = ?').get(submissionId);
  return { review, published, status };
}

test('07：同じ候補を2回採用しても、公開は1件・2回目は審査済み（409）', async () => {
  const { review, published, status } = await setup();
  const first = await review('approved');
  assert.equal(first.status, 200);
  const second = await review('approved');
  assert.equal(second.status, 409);
  assert.equal(published(), 1);
  assert.equal(status().status, 'approved');
  assert.equal(status().catalog_id, first.json.catalogId);
});

// 2つのタブが「まだ未審査」と読んでから書く場面を必ず作る（2つがそろうまで候補の読み取りを待たせる）。
function racingReviews(db) {
  const waiting = [];
  return {
    ...db,
    batch: db.batch,
    prepare(sql) {
      const statement = db.prepare(sql);
      if (!/SELECT submission_id, source_mode, source_question_id, title, choices_json, status/.test(sql)) return statement;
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

test('07：別のタブから同時に採用しても、公開は1件', async () => {
  let racing = false;
  const { review, published } = await setup((db) => { const wrapped = racingReviews(db); return { ...db, batch: db.batch, prepare: (sql) => (racing ? wrapped.prepare(sql) : db.prepare(sql)) }; });
  racing = true;
  const statuses = (await Promise.all([review('approved'), review('approved')])).map((result) => result.status).sort();
  assert.deepEqual(statuses, [200, 409]);
  assert.equal(published(), 1);
});

test('07：採用と不採用が別のタブで同時に押されても、決まるのは1つで、不採用なら公開に残らない', async () => {
  let racing = false;
  const { review, published, status } = await setup((db) => { const wrapped = racingReviews(db); return { ...db, batch: db.batch, prepare: (sql) => (racing ? wrapped.prepare(sql) : db.prepare(sql)) }; });
  racing = true;
  const [rejected, approved] = await Promise.all([review('rejected'), review('approved')]);
  assert.deepEqual([rejected.status, approved.status].sort(), [200, 409]);
  assert.equal(published(), status().status === 'approved' ? 1 : 0);
});

test('07：公開の登録のあとで一時障害が起きたら、公開も審査済みも残らず、やり直すと1件', async () => {
  let failOnce = true;
  const { review, published, status } = await setup((db) => ({
    ...db,
    prepare: db.prepare,
    async batch(statements) {
      if (failOnce && statements.length === 2) {
        failOnce = false;
        // 審査済みと公開の登録を流したあとで障害が起きた場面（D1 の batch は1つの取引なので全部戻る）
        return db.batch([...statements, db.prepare('SELECT * FROM no_such_table_for_failure')]);
      }
      return db.batch(statements);
    },
  }));
  const failed = await review('approved');
  assert.equal(failed.status, 500);
  assert.equal(published(), 0);
  assert.equal(status().status, 'pending');
  assert.equal((await review('approved')).status, 200);
  assert.equal(published(), 1);
});
