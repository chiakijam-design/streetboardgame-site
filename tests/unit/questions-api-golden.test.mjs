// 2026-12-04（作り直しの安全網 P0-W）：src/questions/api.js の今の応答と、D1 に書いた中身を golden に固める。
// W3（DB の読み書きを1か所にまとめる）で、お題の一覧・表示とスキップの数・お題の送信・通報・運営の審査が
// 「状態コード・JSON・D1 に残る行」まで変わらないことを確かめるためのもの。
// - D1 は migrations/ を全部入れた偽物。運営の鍵は試し用の値（本物ではない）。
// - 大きな一覧（お題の全件・運営の一覧）は件数と指紋（sha256）と先頭だけを残す。
// - golden は tests/golden/questions-api.json。意図して応答を変えたときだけ：
//   UPDATE_GOLDEN=1 node --test tests/unit/questions-api-golden.test.mjs
import test from 'node:test';
import { handleQuestionApi } from '../../src/questions/api.js';
import { createAdminSession, generateAdminTotp } from '../../src/admin/auth.js';
import { compareGolden, createMasker, migratedD1, dumpTable, fixedClock, blockNetwork, sha256 } from '../helpers/golden.mjs';

const BASE = Date.UTC(2026, 11, 4, 15, 0, 0);
const ORIGIN = 'https://www.streetboardgame.com';
const SECRETS = {
  LIVE_ADMIN_TOKEN: 'golden-admin-token-which-is-longer-than-thirty-two',
  LIVE_ADMIN_TOTP_SECRET: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  LIVE_ADMIN_SESSION_SECRET: 'golden-session-secret-which-is-longer-than-thirty-two',
  WATA_COST_GUARD_MODE: 'enforce',
};

function summarize(value) {
  // 大きい配列は件数・指紋・先頭2件にまとめる。
  if (Array.isArray(value) && value.length > 5) {
    // 指紋は「digest:」をつけて、ハッシュを伏せる処理に巻き込まれないようにする。
    return { count: value.length, sha256: 'digest:' + sha256(JSON.stringify(value)), first: value.slice(0, 2) };
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, summarize(item)]));
  }
  return value;
}

test('お題 API の応答と D1 の中身が golden（tests/golden/questions-api.json）と同じ', async () => {
  const unblock = blockNetwork();
  const clock = fixedClock(BASE);
  const { sqlite, db } = migratedD1();
  const masker = createMasker();
  const maskString = (value) => {
    if (/^[a-f0-9]{64}$/i.test(value)) return masker('sha', value);
    let out = value.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, (id) => masker('uuid', id));
    out = out.replace(/CUS(?:EN)?[0-9A-F]{20}/g, (id) => masker('catalog', id));
    out = out.replace(/(?<!digest:)[a-f0-9]{64}/gi, (hash) => masker('sha', hash));
    // 表示とスキップの数の「通行証」（署名つき）は丸ごと伏せる。
    if (/^[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{20,}$/.test(out)) return masker('selection-token', out);
    return out;
  };
  const mask = (value) => {
    if (typeof value === 'string') return maskString(value);
    if (Array.isArray(value)) return value.map(mask);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mask(v)]));
    return value;
  };
  const steps = [];
  const env = { REMOTE_DB: db, ...SECRETS };
  async function call(label, method, path, { body, headers = {}, rawBody, record = true, summary = false } = {}) {
    clock.advance(1000);
    const init = { method, headers: { 'cf-connecting-ip': '203.0.113.10', ...headers } };
    if (rawBody !== undefined) init.body = rawBody;
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    const pathname = new URL(ORIGIN + path).pathname;
    const response = await handleQuestionApi(new Request(ORIGIN + path, init), env, pathname);
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { text }; }
    if (record) {
      steps.push({
        step: label, request: maskString(`${method} ${path}`), status: response.status,
        headers: Object.fromEntries([...response.headers.entries()].sort(([a], [b]) => a.localeCompare(b))),
        body: summary ? summarize(mask(json)) : mask(json),
      });
    }
    return { status: response.status, json };
  }
  try {
    await call('前もっての問い合わせ', 'OPTIONS', '/api/questions/catalog');
    await call('お題の一覧', 'GET', '/api/questions/catalog', { summary: true });
    await call('はやりのお題（日本語）', 'GET', '/api/questions/trends', { summary: true });
    await call('はやりのお題（英語）', 'GET', '/api/questions/trends?lang=en', { summary: true });

    await call('通行証：端末の印が短い', 'POST', '/api/questions/selection-session', { body: { deviceId: 'short' } });
    const session = await call('通行証：作る', 'POST', '/api/questions/selection-session', { body: { deviceId: 'golden-device-0123456789' } });
    const token = session.json.sessionToken;
    const event = (extra) => ({ questionId: 'Q001', mode: 'challenge', event: 'shown', sessionToken: token, ...extra });
    await call('表示の数：通行証なし', 'POST', '/api/questions/selection-events', { body: event({ sessionToken: '' }) });
    await call('表示の数：書きかえた通行証', 'POST', '/api/questions/selection-events', { body: event({ sessionToken: token.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')) }) });
    await call('表示の数：お題の印が変', 'POST', '/api/questions/selection-events', { body: event({ questionId: '!' }) });
    await call('表示の数：遊び方が変', 'POST', '/api/questions/selection-events', { body: event({ mode: 'party' }) });
    await call('表示の数：できごとが変', 'POST', '/api/questions/selection-events', { body: event({ event: 'clicked' }) });
    await call('表示の数：表示した', 'POST', '/api/questions/selection-events', { body: event() });
    await call('表示の数：同じものをもう一度', 'POST', '/api/questions/selection-events', { body: event() });
    await call('表示の数：スキップした', 'POST', '/api/questions/selection-events', { body: event({ event: 'skipped' }) });
    await call('表示の数：違う送り元の通行証', 'POST', '/api/questions/selection-events', { body: event({ questionId: 'Q002' }), headers: { 'cf-connecting-ip': '198.51.100.7' } });

    const question = { sourceQuestionId: 'Q001', title: '自作した問題はどれ？', choices: ['その1', 'その2', 'その3', 'その4', 'その5'] };
    await call('お題の送信：同意なし', 'POST', '/api/questions/submissions', { body: { consent: false, sourceMode: 'challenge', questions: [question] } });
    await call('お題の送信：空', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: [] } });
    await call('お題の送信：選択肢が4つ', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: [{ ...question, choices: ['1', '2', '3', '4'] }] } });
    await call('お題の送信：電話番号と SNS の ID', 'POST', '/api/questions/submissions', {
      body: { consent: true, sourceMode: 'challenge', questions: [{ sourceQuestionId: null, title: '連絡先はどれ？', choices: ['090-1234-5678', '@school_friend', 'その3', 'その4', 'その5'] }] },
    });
    const submitted = await call('お題の送信：1問', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: [question] } });
    const flagged = await call('お題の送信：重点審査の印がつく', 'POST', '/api/questions/submissions', {
      body: { consent: true, sourceMode: 'live-challenge', questions: [{ sourceQuestionId: null, title: 'クラスでいじめるなら誰？', choices: ['候補1', '候補2', '候補3', '候補4', '候補5'] }] },
    });
    const english = await call('お題の送信：英語', 'POST', '/api/questions/submissions', {
      body: { consent: true, sourceMode: 'challenge-en', questions: [{ sourceQuestionId: null, title: 'Which snack do I pick?', choices: ['Chips', 'Cookies', 'Fruit', 'Candy', 'Nuts'] }] },
    });
    // 1つの送り元から1日20問まで。
    const many = Array.from({ length: 10 }, (_, i) => ({ sourceQuestionId: null, title: `たくさん送る${i}`, choices: ['1', '2', '3', '4', '5'] }));
    await call('お題の送信：10問', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: many }, headers: { 'cf-connecting-ip': '198.51.100.20' }, record: false });
    await call('お題の送信：さらに10問', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: many }, headers: { 'cf-connecting-ip': '198.51.100.20' }, record: false });
    await call('お題の送信：21問目', 'POST', '/api/questions/submissions', { body: { consent: true, sourceMode: 'challenge', questions: [question] }, headers: { 'cf-connecting-ip': '198.51.100.20' } });

    await call('通報：理由なし', 'POST', '/api/questions/catalog/Q001/report', { body: { reason: 'nope' } });
    await call('通報：共通のお題は通報できない', 'POST', '/api/questions/catalog/Q001/report', { body: { reason: 'other' } });

    await call('運営：ログインなし', 'GET', '/api/questions/admin/overview');
    clock.advance(1000);
    const otp = await generateAdminTotp(SECRETS.LIVE_ADMIN_TOTP_SECRET, Date.now());
    const login = await createAdminSession(new Request(ORIGIN + '/api/questions/admin/session', {
      method: 'POST', headers: { 'x-live-admin-token': SECRETS.LIVE_ADMIN_TOKEN, 'x-live-admin-otp': otp },
    }), env, Date.now());
    const admin = { cookie: String(login.cookie).split(';', 1)[0], 'x-admin-csrf': login.csrfToken, origin: ORIGIN };
    await call('運営：一覧', 'GET', '/api/questions/admin/overview', { headers: admin, summary: true });
    await call('運営：一覧（審査待ちのページ）', 'GET', '/api/questions/admin/overview?view=pending&limit=5', { headers: admin, summary: true });
    await call('運営：書きかえに CSRF の印がない', 'POST', `/api/questions/admin/submissions/${submitted.json.submissionIds[0]}/review`, { body: { decision: 'approved' }, headers: { cookie: admin.cookie } });
    await call('運営：審査の決定が変', 'POST', `/api/questions/admin/submissions/${submitted.json.submissionIds[0]}/review`, { body: { decision: 'maybe' }, headers: admin });
    await call('運営：ない送信', 'POST', '/api/questions/admin/submissions/00000000-0000-4000-8000-000000000000/review', { body: { decision: 'approved' }, headers: admin });
    const approved = await call('運営：採用', 'POST', `/api/questions/admin/submissions/${submitted.json.submissionIds[0]}/review`, { body: { decision: 'approved', reviewNote: 'よい' }, headers: admin });
    await call('運営：もう一度審査', 'POST', `/api/questions/admin/submissions/${submitted.json.submissionIds[0]}/review`, { body: { decision: 'rejected' }, headers: admin });
    await call('運営：不採用', 'POST', `/api/questions/admin/submissions/${flagged.json.submissionIds[0]}/review`, { body: { decision: 'rejected', reviewNote: 'いじめ' }, headers: admin });
    await call('運営：英語を採用', 'POST', `/api/questions/admin/submissions/${english.json.submissionIds[0]}/review`, { body: { decision: 'approved' }, headers: admin });
    await call('運営：お題を直す', 'PUT', `/api/questions/admin/catalog/${approved.json.catalogId}`, {
      body: { title: '自作した問題はどれ？（直し）', choices: ['その1', 'その2', 'その3', 'その4', 'その5'], sourceKind: 'custom', status: 'approved', category: 'みんなのお題' }, headers: admin,
    });
    await call('運営：お題を直す（選択肢が足りない）', 'PUT', '/api/questions/admin/catalog/HLD999', { body: { title: 'x', choices: ['1'] }, headers: admin });

    const custom = approved.json.catalogId;
    await call('通報：みんなのお題（その他）', 'POST', `/api/questions/catalog/${custom}/report`, { body: { reason: 'other', deviceId: 'golden-reporter-0001', detail: '気になる' } });
    await call('通報：同じ端末からもう一度', 'POST', `/api/questions/catalog/${custom}/report`, { body: { reason: 'other', deviceId: 'golden-reporter-0001' } });
    const reporterHash = sqlite.prepare('SELECT ip_hash FROM question_reports ORDER BY reported_at LIMIT 1').get().ip_hash;
    await call('運営：通報した人を止める', 'POST', `/api/questions/admin/reporters/${reporterHash}/restrict`, { body: { reason: 'いたずら' }, headers: admin });
    await call('通報：止めた人から', 'POST', `/api/questions/catalog/${custom}/report`, { body: { reason: 'bullying', deviceId: 'golden-reporter-0001' } });
    await call('運営：止めたのを戻す', 'POST', `/api/questions/admin/reporters/${reporterHash}/restore`, { body: {}, headers: admin });
    await call('通報：別の端末から重い理由（一時隔離）', 'POST', `/api/questions/catalog/${custom}/report`, { body: { reason: 'bullying', deviceId: 'golden-reporter-0002' } });
    await call('お題の一覧：隔離のあと', 'GET', '/api/questions/catalog', { summary: true });
    await call('運営：一覧（隔離のあと）', 'GET', '/api/questions/admin/overview', { headers: admin, summary: true });
    await call('ない道', 'GET', '/api/questions/no-such');
    await call('運営のない道', 'GET', '/api/questions/admin/no-such', { headers: admin });

    const noStorage = await handleQuestionApi(new Request(ORIGIN + '/api/questions/catalog'), {}, '/api/questions/catalog');
    const tables = {
      question_submissions: 'submitted_at, title', question_submission_flags: 'created_at', question_reports: 'reported_at',
      question_selection_events: 'created_at, event', question_selection_stats: 'question_id, mode', question_reporter_restrictions: 'created_at',
      question_submission_limits: 'question_count', question_report_rate_limits: 'window_start, report_count',
    };
    const dump = {};
    for (const [table, order] of Object.entries(tables)) dump[table] = mask(dumpTable(sqlite, table, order));
    dump.question_catalog_changed = mask(sqlite.prepare('SELECT * FROM question_catalog WHERE updated_at >= ? ORDER BY created_at, question_id').all(BASE).map((row) => ({ ...row })));
    dump.question_catalog_count = sqlite.prepare('SELECT status, COUNT(*) AS n FROM question_catalog GROUP BY status ORDER BY status').all().map((row) => ({ ...row }));

    compareGolden('questions-api', {
      note: 'tests/unit/questions-api-golden.test.mjs が作る。手で直さない',
      steps,
      tables: dump,
      noStorage: { status: noStorage.status, body: await noStorage.json() },
    });
  } finally {
    clock.restore();
    sqlite.close();
    unblock();
  }
});
