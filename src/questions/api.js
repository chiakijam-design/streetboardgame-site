import { requireAdminSession } from '../admin/auth.js';
import { submissionPageOptions } from './operations-pagination.js';
import { recordOpsEvent, redactRoute } from '../ops/events.js';
import { scanQuestionSafety } from './safety.js';
import { clipText } from '../challenge/name.js';
import { getQuestionTrendMetrics } from './trends.js';
import { consumeCostBudget, costBudgetResponse } from '../cost/guard.js';
import { ensureQuestionSchema } from '../db/question-schema.js';
import { questionSubmissionInsertStatement, readPendingQuestionSubmissionsPage, readQuestionSubmissionsForOperations, countPendingQuestionSubmissions, readQuestionSubmissionForReview, questionSubmissionReviewStatement } from '../db/question-submissions.js';
import { questionSubmissionFlagsInsertStatement } from '../db/question-submission-flags.js';
import { isSubmissionSourceMode, sourceModeLanguage, catalogIdPrefix, catalogIdLanguage } from './question-language.js';
import { readPublicQuestionCatalog, readNonApprovedQuestionIds, readQuestionCatalogForOperations, readQuestionCatalogReportTarget, quarantineQuestionCatalogRow, approvedQuestionCatalogInsertStatement, questionReportReviewStatement, saveQuestionCatalogStatement, readQuestionCatalogRowForOperations } from '../db/question-catalog.js';
import { readQuestionSelectionStats, addQuestionSelectionStatAfterInsert, readQuestionSelectionStatsForOperations } from '../db/question-selection-stats.js';
import { insertQuestionSelectionEventWithinLimit, readQuestionSelectionEventKey } from '../db/question-selection-events.js';
import { insertQuestionReport, countQuestionReports, readQuestionReportsForOperations } from '../db/question-reports.js';
import { revokeQuestionReporterRestriction, saveQuestionReporterRestriction, readActiveQuestionReporterRestriction } from '../db/question-reporter-restrictions.js';
import { deleteExpiredQuestionReportRateLimits, claimQuestionReportRateLimit, releaseQuestionReportRateLimit } from '../db/question-report-rate-limits.js';
import { deleteExpiredQuestionSubmissionLimits, claimQuestionSubmissionLimit, releaseQuestionSubmissionLimit } from '../db/question-submission-limits.js';
import { senderDigest } from '../security/sender-key.js';

const DAILY_QUESTION_LIMIT = 20;
const MAX_BATCH_SIZE = 10;
const REPORT_REASONS = new Set([
  'personal-information',
  'sexual-content',
  'bullying',
  'appearance-attack',
  'discrimination',
  'other',
]);
const REPORT_RATE_LIMIT = 5;
const REPORT_WINDOW_MS = 60 * 60 * 1000;

export async function handleQuestionApi(request, env, path) {
  if (request.method === 'OPTIONS') return json({});
  if (!env.REMOTE_DB) return json({ error: 'question-storage-not-configured' }, 503);

  try {
    await ensureQuestionSchema(env.REMOTE_DB);

    if (path === '/api/questions/catalog' && request.method === 'GET') {
      // 2026-12-07（Fable 5.2 の見直し 高1）：前は開くたびに D1 のお題を丸ごと読んでいた（約1,650行）。
      // 人が多い日は D1 の無料の読み取り枠を使い切って全部止まるので、Cloudflare の入れ物（Cache API・無料）に5分だけ置く。
      // 非公開にしたお題が消えるのは最大5分遅れる（部屋を作るときはサーバーが今の状態で確かめるので、遊べないお題では作れない）
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const cacheKey = new Request(new URL('/api/questions/catalog?v=1', request.url).toString());
      if (cache) {
        const hit = await cache.match(cacheKey).catch(() => null);
        if (hit) return new Response(hit.body, { status: 200, headers: { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' } });
      }
      const [{ questions, hiddenIds }, selectionStats] = await Promise.all([
        publicCatalog(env),
        publicSelectionStats(env),
      ]);
      const body = JSON.stringify({ questions, hiddenIds, selectionStats });
      if (cache) await cache.put(cacheKey, new Response(body, { headers: { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'public, max-age=300' } })).catch(() => {});
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' } });
    }

    if (path === '/api/questions/trends' && request.method === 'GET') {
      const language = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'ja';
      return json(await getQuestionTrendMetrics(env, language));
    }

    if (path === '/api/questions/selection-session' && request.method === 'POST') {
      return await createSelectionSession(request, env);
    }

    if (path === '/api/questions/selection-events' && request.method === 'POST') {
      return await recordSelectionEvent(request, env);
    }

    if (path === '/api/questions/submissions' && request.method === 'POST') {
      return await createSubmissions(request, env);
    }

    const reportRoute = path.match(/^\/api\/questions\/catalog\/([A-Za-z0-9_-]{2,80})\/report$/);
    if (reportRoute && request.method === 'POST') {
      return await reportCatalogQuestion(request, env, reportRoute[1]);
    }

    if (path.startsWith('/api/questions/admin/')) {
      await requireAdminSession(request, env, Date.now(), { mutation: request.method !== 'GET' });
    }

    if (path === '/api/questions/admin/overview' && request.method === 'GET') {
      const url = new URL(request.url);
      const page = submissionPageOptions(url);
      const pendingOnly = Boolean(page && url.searchParams.get('view') === 'pending');
      const budget = await consumeCostBudget(env, pendingOnly ? 'overview-pending' : 'overview-full');
      if (!budget.allowed) return costBudgetResponse(budget);
      return json(await adminOverview(env, page, pendingOnly));
    }

    const reviewRoute = path.match(/^\/api\/questions\/admin\/submissions\/([a-f0-9-]{36})\/review$/i);
    if (reviewRoute && request.method === 'POST') {
      return await reviewSubmission(request, env, reviewRoute[1]);
    }

    const catalogRoute = path.match(/^\/api\/questions\/admin\/catalog\/([A-Za-z0-9_-]{2,80})$/);
    if (catalogRoute && request.method === 'PUT') {
      return await saveCatalogQuestion(request, env, catalogRoute[1]);
    }

    const reporterRestrictionRoute = path.match(/^\/api\/questions\/admin\/reporters\/([a-f0-9]{64})\/(restrict|restore)$/i);
    if (reporterRestrictionRoute && request.method === 'POST') {
      return await updateReporterRestriction(request, env, reporterRestrictionRoute[1], reporterRestrictionRoute[2]);
    }

    return json({ error: 'not-found' }, 404);
  } catch (error) {
    const status = Number(error?.status) || 500;
    const traceId = crypto.randomUUID();
    if (status >= 500) {
      await recordOpsEvent(env, {
        category: 'application', severity: 'critical', eventType: 'question-api-error',
        message: error?.message || 'question-api-error',
        metadata: { path: redactRoute(path), method: request.method, status, traceId },
      }).catch(() => {});
      return json({ error: 'internal-error', traceId }, status);
    }
    return json({ error: error?.message || 'question-api-error', ...(error?.details || {}) }, status);
  }
}

async function createSubmissions(request, env) {
  const body = await readJson(request);
  if (body.consent !== true) throw apiError('question-submission-consent-required', 400);
  const sourceMode = normalizeSourceMode(body.sourceMode);
  const questions = Array.isArray(body.questions) ? body.questions.slice(0, MAX_BATCH_SIZE).map(sanitizeQuestion) : [];
  if (!questions.length) throw apiError('question-submission-empty', 400);
  const safetyResults = questions.map(scanQuestionSafety);
  const personalInfoFlags = [...new Set(safetyResults.flatMap((result) => result.personalInfoFlags))];
  if (personalInfoFlags.length) {
    throw apiError('question-personal-information-detected', 400, { flags: personalInfoFlags });
  }

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  // 2026-12-04（Astra 見直し25）：用途（送る）と日付を入れた、秘密の鍵つきの値。ほかの用途・ほかの日とは結び付かない。
  const ipHash = await requestIpHash(request, env, `submit:${day}`);
  const limit = await consumeDailyLimit(env, ipHash, questions.length, now);
  const submissions = questions.map((question) => ({
    submissionId: crypto.randomUUID(),
    ...question,
  }));
  const statements = [];
  submissions.forEach((submission, index) => {
    statements.push(questionSubmissionInsertStatement(
      env.REMOTE_DB,
      submission.submissionId,
      sourceMode,
      submission.sourceQuestionId,
      submission.title,
      JSON.stringify(submission.choices),
      now,
      ipHash,
    ));
    const flags = safetyResults[index].moderationFlags;
    if (flags.length) {
      statements.push(questionSubmissionFlagsInsertStatement(env.REMOTE_DB, submission.submissionId, JSON.stringify(flags), now));
    }
  });
  try {
    await env.REMOTE_DB.batch(statements);
  } catch (error) {
    // 2026-12-04（Astra 見直し06）：保存できなかった分は、1日の枠から返す
    await releaseQuestionSubmissionLimit(env.REMOTE_DB, limit.rateKey, limit.increment).catch(() => {});
    throw error;
  }
  return json({ submitted: submissions.length, submissionIds: submissions.map((item) => item.submissionId) }, 201);
}

async function publicCatalog(env) {
  const result = await readPublicQuestionCatalog(env.REMOTE_DB);
  const rows = (result?.results || []).map(mapCatalogRow);
  // 2026-12-05（F1 Codex 02）：非公開にした投稿のお題も番号だけは知らせる（下書きに残ったお題を再開のときに差し替えるため。
  // 前は既定のお題だけで、部屋を作るときにサーバーが断っても、読み込み直しても同じお題が残った）。
  const hiddenResult = await readNonApprovedQuestionIds(env.REMOTE_DB);
  const hiddenIds = [...new Set([
    ...rows.filter((row) => row.status !== 'approved').map((row) => row.id),
    ...(hiddenResult?.results || []).map((row) => String(row.question_id)),
  ])];
  // Public data carries only what the game needs: ID, title, choices, category,
  // plus the kind (built-in / user-made / candidate) and language used to pick
  // cards. Report counts, quarantine notes and history stay admin-only
  // (2026-11-15). Built-in questions taken out of use are listed by ID only.
  return {
    questions: rows.filter((row) => row.status === 'approved').map(publicQuestion),
    hiddenIds,
  };
}

function publicQuestion(row) {
  return { id: row.id, title: row.title, category: row.category, choices: row.choices, sourceKind: row.sourceKind, language: row.language };
}

async function publicSelectionStats(env) {
  const result = await readQuestionSelectionStats(env.REMOTE_DB);
  return (result?.results || []).map(mapSelectionStatsRow);
}

async function recordSelectionEvent(request, env) {
  const body = await readJson(request);
  const selectionSession = await verifySelectionSession(body.sessionToken, env);
  const questionId = sanitizeShortText(body.questionId, 80);
  if (!/^[A-Za-z0-9_-]{2,80}$/.test(questionId)) {
    throw apiError('question-selection-id-invalid', 400);
  }
  const mode = body.mode === 'live' ? 'live' : body.mode === 'challenge' ? 'challenge' : '';
  if (!mode) throw apiError('question-selection-mode-invalid', 400);
  const event = body.event === 'shown' ? 'shown' : body.event === 'skipped' ? 'skipped' : '';
  if (!event) throw apiError('question-selection-event-invalid', 400);
  const now = Date.now();
  const ipHash = await requestIpHash(request, env, 'selection');
  // 2026-12-04（Astra 見直し25）：切りかえ前に発行した券（最長2時間）は、前の値でも受け付ける。記録は新しい値で行う。
  if (selectionSession.ipHash !== ipHash && selectionSession.ipHash !== await legacyRequestIpHash(request)) {
    throw apiError('question-selection-session-invalid', 403);
  }
  const eventKey = await sha256Hex([
    selectionSession.sessionId, selectionSession.deviceHash, questionId, mode, event,
  ].join(':'));
  // 2026-12-05（F1 Codex 11）：上限の確かめ・記録の追加・合計への加算を1つの一括（取引）で確定する。
  // 前は別々に確定していたので、合計の更新だけが失敗すると再送しても数に入らず、同時に届くと上限を超えて受け付けた。
  const results = await env.REMOTE_DB.batch([
    insertQuestionSelectionEventWithinLimit(env.REMOTE_DB, eventKey, selectionSession.sessionId, selectionSession.deviceHash, ipHash,
      questionId, mode, event, now, now - REPORT_WINDOW_MS, 1200, 600),
    addQuestionSelectionStatAfterInsert(
      env.REMOTE_DB,
      questionId,
      mode,
      event === 'shown' ? 1 : 0,
      event === 'skipped' ? 1 : 0,
      event === 'shown' ? now : null,
      event === 'skipped' ? now : null,
    ),
  ]);
  if (Number(results?.[0]?.meta?.changes || 0) > 0) return json({ recorded: true });
  if (await readQuestionSelectionEventKey(env.REMOTE_DB, eventKey)) return json({ recorded: false, duplicate: true });
  await recordOpsEvent(env, {
    category: 'security', severity: 'warning', eventType: 'question-selection-rate-limited',
    message: '大量の問題選択イベントを制限しました。',
    metadata: { ipHash, deviceHash: selectionSession.deviceHash },
  }).catch(() => {});
  throw apiError('question-selection-rate-limited', 429);
}

async function createSelectionSession(request, env) {
  const body = await readJson(request);
  const rawDeviceId = sanitizeShortText(body.deviceId, 120);
  if (!/^[A-Za-z0-9_-]{16,120}$/.test(rawDeviceId)) {
    throw apiError('question-selection-device-invalid', 400);
  }
  const now = Date.now();
  const ipHash = await requestIpHash(request, env, 'selection');
  const deviceHash = await sha256Hex(`question-device:${rawDeviceId}`);
  const payload = {
    version: 1,
    sessionId: crypto.randomUUID(),
    deviceHash,
    ipHash,
    expiresAt: now + 2 * 60 * 60 * 1000,
  };
  const encoded = encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signSelectionPayload(encoded, env);
  return json({ sessionToken: `${encoded}.${signature}`, expiresAt: payload.expiresAt }, 201);
}

async function verifySelectionSession(value, env, now = Date.now()) {
  const [payload, signature, extra] = String(value || '').split('.');
  if (!payload || !signature || extra) throw apiError('question-selection-session-required', 401);
  const expected = await signSelectionPayload(payload, env);
  if (!constantTimeEqual(signature, expected)) throw apiError('question-selection-session-invalid', 403);
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
  } catch (error) {
    throw apiError('question-selection-session-invalid', 403);
  }
  if (parsed?.version !== 1 || !/^[a-f0-9-]{36}$/i.test(String(parsed.sessionId || ''))
    || !/^[a-f0-9]{64}$/i.test(String(parsed.deviceHash || ''))
    || !/^[a-f0-9]{64}$/i.test(String(parsed.ipHash || ''))
    || Number(parsed.expiresAt) <= now || Number(parsed.expiresAt) > now + 2 * 60 * 60 * 1000) {
    throw apiError('question-selection-session-expired', 401);
  }
  return parsed;
}

async function signSelectionPayload(payload, env) {
  const secret = String(env?.QUESTION_EVENT_SIGNING_SECRET || env?.LIVE_ADMIN_SESSION_SECRET || '');
  if (secret.length < 32) throw apiError('question-selection-signing-not-configured', 503);
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return encodeBase64Url(new Uint8Array(signature));
}

async function adminOverview(env, submissionPage = null, pendingOnly = false) {
  const [catalogResult, submissionResult, selectionStatsResult, pendingCountResult] = await Promise.all([
    pendingOnly ? null : readQuestionCatalogForOperations(env.REMOTE_DB),
    submissionPage ? readPendingQuestionSubmissionsPage(env.REMOTE_DB, submissionPage.limit, submissionPage.offset) : readQuestionSubmissionsForOperations(env.REMOTE_DB),
    pendingOnly ? null : readQuestionSelectionStatsForOperations(env.REMOTE_DB),
    submissionPage ? countPendingQuestionSubmissions(env.REMOTE_DB) : null,
  ]);
  return {
    catalog: (catalogResult?.results || []).map(mapCatalogRow),
    submissions: (submissionResult?.results || []).map(mapSubmissionRow),
    selectionStats: (selectionStatsResult?.results || []).map(mapSelectionStatsRow),
    reports: pendingOnly ? [] : await listQuestionReports(env),
    ...(pendingOnly ? { pendingOnly: true } : {}),
    ...(submissionPage ? { submissionPagination: { ...submissionPage, total: Number(pendingCountResult?.total || 0) } } : {}),
  };
}

async function reportCatalogQuestion(request, env, questionId) {
  const body = await readJson(request);
  const reason = REPORT_REASONS.has(body.reason) ? body.reason : '';
  if (!reason) throw apiError('question-report-reason-required', 400);
  const current = await readQuestionCatalogReportTarget(env.REMOTE_DB, questionId);
  if (!current || current.source_kind !== 'custom') {
    throw apiError('question-report-not-available', 404);
  }

  const now = Date.now();
  const rawDeviceId = sanitizeShortText(body.deviceId, 120);
  // 2026-12-04（Astra 見直し25）：端末の番号がないときの通報者の値は、通報だけに使う鍵つきの値にする。
  // 運営が付けた通報の制限が切りかえで外れないよう、前の値（保存はしない）でも制限を確かめる。
  const reporterHash = rawDeviceId
    ? await sha256Hex(`question-reporter:${rawDeviceId}`)
    : await requestIpHash(request, env, 'reporter');
  await assertReporterAllowed(env, rawDeviceId ? [reporterHash] : [reporterHash, await legacyRequestIpHash(request)], now);
  const windowStart = Math.floor(now / REPORT_WINDOW_MS) * REPORT_WINDOW_MS;
  const rateKey = await consumeReportRateLimit(env, await requestIpHash(request, env, `report-rate:${windowStart}`), now);
  let insert;
  try {
    insert = await insertQuestionReport(
      env.REMOTE_DB,
      crypto.randomUUID(), questionId, reason, sanitizeShortText(body.detail, 300), now, reporterHash,
    );
  } catch (error) {
    // 2026-12-04（Astra 見直し06）：保存できなかった通報は、回数の枠から返す
    await releaseQuestionReportRateLimit(env.REMOTE_DB, rateKey).catch(() => {});
    throw error;
  }
  const duplicate = Number(insert?.meta?.changes || 0) !== 1;
  const counts = await countQuestionReports(env.REMOTE_DB, questionId);
  const reportCount = Number(counts?.report_count || 0);
  const seriousCount = Number(counts?.serious_count || 0);
  const quarantine = seriousCount >= 1 || reportCount >= 2;
  if (quarantine && current.status !== 'quarantined') {
    await quarantineQuestionCatalogRow(env.REMOTE_DB, now, reason, now, questionId);
    await recordOpsEvent(env, {
      category: 'moderation', severity: seriousCount ? 'critical' : 'warning',
      eventType: 'question-auto-quarantined', code: questionId,
      message: '通報しきい値に達した問題を一時隔離しました。',
      metadata: { questionId, reason, reportCount, seriousCount },
    }).catch(() => {});
  }
  return json({ questionId, duplicate, reportCount, quarantined: quarantine || current.status === 'quarantined' });
}

async function listQuestionReports(env) {
  const result = await readQuestionReportsForOperations(env.REMOTE_DB, Date.now());
  return (result?.results || []).map((row) => ({
    id: row.report_id,
    questionId: row.question_id,
    reason: row.reason,
    detail: row.detail || '',
    reportedAt: Number(row.reported_at),
    reporterHash: row.ip_hash,
    reporterRestricted: Boolean(row.reporter_restricted),
  }));
}

async function updateReporterRestriction(request, env, reporterHash, action) {
  const body = await readJson(request);
  const now = Date.now();
  if (action === 'restore') {
    await revokeQuestionReporterRestriction(env.REMOTE_DB, now, reporterHash);
    return json({ reporterHash, restricted: false });
  }
  const expiresAt = body.permanent === true ? null : now + 30 * 24 * 60 * 60 * 1000;
  await saveQuestionReporterRestriction(env.REMOTE_DB, reporterHash, sanitizeShortText(body.reason, 180), now, expiresAt);
  return json({ reporterHash, restricted: true, expiresAt });
}

async function assertReporterAllowed(env, reporterHashes, now) {
  for (const reporterHash of new Set(reporterHashes)) {
    const row = await readActiveQuestionReporterRestriction(env.REMOTE_DB, reporterHash, now);
    if (row) throw apiError('question-reporter-restricted', 403);
  }
}

async function consumeReportRateLimit(env, reporterHash, now) {
  const windowStart = Math.floor(now / REPORT_WINDOW_MS) * REPORT_WINDOW_MS;
  const rateKey = `${windowStart}:${reporterHash}`;
  await deleteExpiredQuestionReportRateLimits(env.REMOTE_DB, now);
  // 2026-12-04（Astra 見直し06）：上限の確かめと確保を1つの文で行う（同時に来ても上限を超えない）
  const claimed = await claimQuestionReportRateLimit(env.REMOTE_DB, rateKey, windowStart, windowStart + REPORT_WINDOW_MS, REPORT_RATE_LIMIT);
  if (Number(claimed?.meta?.changes || 0) !== 1) {
    await recordOpsEvent(env, {
      category: 'security', severity: 'warning', eventType: 'question-report-rate-limited',
      message: '同一送信元からの大量通報を制限しました。', metadata: { reporterHash },
    }).catch(() => {});
    throw apiError('question-report-rate-limited', 429);
  }
  return rateKey;
}

async function reviewSubmission(request, env, submissionId) {
  const body = await readJson(request);
  const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : '';
  if (!decision) throw apiError('review-decision-invalid', 400);
  const current = await readQuestionSubmissionForReview(env.REMOTE_DB, submissionId);
  if (!current) throw apiError('submission-not-found', 404);
  if (current.status !== 'pending') throw apiError('submission-already-reviewed', 409);

  const now = Date.now();
  const reviewNote = sanitizeShortText(body.reviewNote, 300);
  let catalogId = null;
  const statements = [];
  if (decision === 'approved') {
    const question = sanitizeQuestion({
      title: body.title || current.title,
      choices: body.choices || JSON.parse(current.choices_json),
      sourceQuestionId: current.source_question_id,
    });
    // 2026-12-05（F1 Codex 10）：番号の頭は投稿した画面の言語で決める（src/questions/question-language.js）
    const submissionLanguage = sourceModeLanguage(current.source_mode);
    // 2026-12-04（Astra 見直し07）：番号は候補ごとに決まった値（採用のたびに新しい番号を作らない）。
    catalogId = `${catalogIdPrefix(submissionLanguage)}${(await sha256Hex(`question-submission:${submissionId}`)).slice(0, 20).toUpperCase()}`;
    statements.push(
      questionSubmissionReviewStatement(env.REMOTE_DB, decision, now, reviewNote, catalogId, submissionId),
      approvedQuestionCatalogInsertStatement(
        env.REMOTE_DB,
        catalogId,
        question.sourceQuestionId,
        question.title,
        sanitizeShortText(body.category, 60) || (submissionLanguage !== 'ja' ? 'Community questions' : 'みんなのお題'),
        JSON.stringify(question.choices),
        1,
        1,
        now,
        now,
        submissionId,
      ),
    );
  } else {
    statements.push(questionSubmissionReviewStatement(env.REMOTE_DB, decision, now, reviewNote, catalogId, submissionId));
  }

  // 審査済みの記録と公開の登録は、同じ一括（D1 の batch は1つの取引）で確定する。
  // ほかのタブ・再送ですでに審査済みなら、何も変えずに 409 を返す。
  const results = await env.REMOTE_DB.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1) throw apiError('submission-already-reviewed', 409);
  return json({ submissionId, status: decision, catalogId,
    question: catalogId ? await catalogQuestionForOperations(env, catalogId) : null });
}

async function saveCatalogQuestion(request, env, questionId) {
  const body = await readJson(request);
  const question = sanitizeQuestion(body);
  const sourceKind = body.sourceKind === 'custom'
    ? 'custom'
    : body.sourceKind === 'candidate'
      ? 'candidate'
      : 'static';
  const sourceRef = sanitizeShortText(body.sourceRef, 80) || questionId;
  const status = normalizeCatalogStatus(body.status);
  const now = Date.now();
  // 2026-12-31：画面が読んだときの更新時刻。送ってこない古い画面は null（隠れたお題を公開に戻す保存だけ断る）
  const expectedUpdatedAt = Number.isFinite(body.updatedAt) ? body.updatedAt : null;
  const saved = await env.REMOTE_DB.batch([questionReportReviewStatement(env.REMOTE_DB, questionId, status, now, expectedUpdatedAt), saveQuestionCatalogStatement(
    env.REMOTE_DB,
    questionId,
    sourceKind,
    sourceRef,
    question.title,
    sanitizeShortText(body.category, 60) || 'みんなのお題',
    JSON.stringify(question.choices),
    status,
    status === 'approved' ? 1 : 0,
    status === 'approved' ? 1 : 0,
    // 標準のお題をはじめて直したときの行。足した日ではないので「新着」に出さない（2026-12-31）
    sourceKind === 'static' ? 0 : now,
    now,
    expectedUpdatedAt,
  )]);
  if (Number(saved?.[1]?.meta?.changes || 0) < 1) throw apiError('question-catalog-conflict', 409);
  return json({ question: await catalogQuestionForOperations(env, questionId) });
}

async function catalogQuestionForOperations(env, questionId) {
  const row = await readQuestionCatalogRowForOperations(env.REMOTE_DB, questionId);
  return row ? mapCatalogRow(row) : null;
}

async function consumeDailyLimit(env, ipHash, increment, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  const rateKey = `${day}:${ipHash}`;
  const expiresAt = now + 2 * 24 * 60 * 60 * 1000;
  await deleteExpiredQuestionSubmissionLimits(env.REMOTE_DB, now);
  // 2026-12-04（Astra 見直し06）：上限の確かめと確保を1つの文で行う（同時に来ても1日の上限を超えない）
  const claimed = await claimQuestionSubmissionLimit(env.REMOTE_DB, rateKey, increment, expiresAt, DAILY_QUESTION_LIMIT);
  if (Number(claimed?.meta?.changes || 0) !== 1) {
    throw apiError('question-submission-rate-limited', 429);
  }
  return { rateKey, increment };
}

function sanitizeQuestion(value) {
  const title = sanitizeShortText(value?.title || value?.text, 180);
  const choices = Array.isArray(value?.choices || value?.options)
    ? (value.choices || value.options).map((choice) => sanitizeShortText(choice, 60))
    : [];
  if (!title || choices.length !== 5 || choices.some((choice) => !choice)) {
    throw apiError('question-invalid', 400);
  }
  return {
    title,
    choices,
    sourceQuestionId: sanitizeShortText(value?.sourceQuestionId || value?.sourceId, 80) || null,
  };
}

function normalizeSourceMode(value) {
  if (isSubmissionSourceMode(value)) return value;
  throw apiError('question-source-mode-invalid', 400);
}

function normalizeCatalogStatus(value) {
  // 2026-12-31：知らない値・抜けた値は断る（前は「採用（公開）」として保存していた）
  if (['approved', 'held', 'disabled', 'quarantined'].includes(value)) return value;
  throw apiError('question-status-invalid', 400);
}

function sanitizeShortText(value, maxLength) {
  return clipText(String(value || '').normalize('NFKC').replace(/\s+/g, ' ').trim(), maxLength);
}

function mapCatalogRow(row) {
  return {
    id: row.question_id,
    sourceKind: row.source_kind,
    sourceRef: row.source_ref || null,
    title: row.title,
    category: row.category,
    choices: parseChoices(row.choices_json),
    status: row.status || 'approved',
    useChallenge: (row.status || 'approved') === 'approved',
    useLive: (row.status || 'approved') === 'approved',
    createdAt: row.created_at == null ? null : Number(row.created_at),
    updatedAt: Number(row.updated_at || 0),
    reportCount: Number(row.report_count || 0),
    lastReportedAt: row.last_reported_at == null ? null : Number(row.last_reported_at),
    quarantinedAt: row.quarantined_at == null ? null : Number(row.quarantined_at),
    quarantineReason: row.quarantine_reason || '',
    previousStatus: row.previous_status || '',
    language: catalogIdLanguage(row.question_id),
  };
}

function mapSelectionStatsRow(row) {
  return {
    questionId: row.question_id,
    mode: row.mode,
    shownCount: Math.max(0, Number(row.shown_count) || 0),
    skipCount: Math.max(0, Number(row.skip_count) || 0),
  };
}

function mapSubmissionRow(row) {
  return {
    id: row.submission_id,
    sourceMode: row.source_mode,
    language: sourceModeLanguage(row.source_mode),
    sourceQuestionId: row.source_question_id || null,
    title: row.title,
    choices: parseChoices(row.choices_json),
    status: row.status,
    submittedAt: Number(row.submitted_at),
    reviewedAt: row.reviewed_at == null ? null : Number(row.reviewed_at),
    reviewNote: row.review_note || '',
    catalogId: row.catalog_id || null,
    safetyFlags: parseStringArray(row.flags_json),
  };
}

function parseChoices(value) {
  try {
    const choices = JSON.parse(value);
    return Array.isArray(choices) ? choices : [];
  } catch (error) {
    return [];
  }
}

function parseStringArray(value) {
  try {
    const values = JSON.parse(value || '[]');
    return Array.isArray(values) ? values.filter((item) => typeof item === 'string') : [];
  } catch (error) {
    return [];
  }
}

function requestIp(request) {
  return String(request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown')
    .split(',')[0].trim();
}

// 2026-12-04（Astra 見直し25）：送り元の値は、用途ごと（送る・選ぶ・通報者・通報の回数）に分けた秘密の鍵つきの値（HMAC）にする。
// 短い回数制限には期間（日・時間の区切り）も入れる。前は公開のコードの決まった文字だけのハッシュで、用途をまたいで同じ値だった。
async function requestIpHash(request, env, purpose) {
  return senderDigest(env, `question-${purpose}:${requestIp(request)}`);
}

// 切りかえ前の値（保存はしない）。発行済みの選択の券と、運営が付けた通報の制限を途中で外さないためだけに使う。
async function legacyRequestIpHash(request) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`question-submit:${requestIp(request)}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}


async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function encodeBase64Url(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(value) {
  const base64 = String(value || '').replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(String(value || '').length / 4) * 4, '=');
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function constantTimeEqual(left, right) {
  const leftBytes = new TextEncoder().encode(String(left || ''));
  const rightBytes = new TextEncoder().encode(String(right || ''));
  let difference = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < Math.max(leftBytes.length, rightBytes.length); index += 1) {
    difference |= (leftBytes[index] || 0) ^ (rightBytes[index] || 0);
  }
  return difference === 0;
}

async function readJson(request) {
  // 2026-12-22（見直し B6）：中身が null・数字・文字・並びの送信は、中身なしとして扱う（500 と「重大」の記録にしない）
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  } catch (error) {
    return {};
  }
}

function apiError(message, status, details = null) {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=UTF-8',
      'cache-control': 'no-store',
    },
  });
}
