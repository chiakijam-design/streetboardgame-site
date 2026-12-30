// 表 question_catalog（お題の一覧）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js・src/questions/api.js から文を1文字も変えずに移した。

export function readQuestionCatalogRowsForPlays(db, ids) {
  return db.prepare(`
      SELECT question_id, status, title AS catalog_title, category AS catalog_category, choices_json AS catalog_choices
      FROM question_catalog WHERE question_id IN (${ids.map(() => '?').join(', ')})
    `).bind(...ids).all();
}

export function readPublicQuestionCatalog(db) {
  return db.prepare(`
    SELECT question_id, source_kind, source_ref, title, category, choices_json,
      status, use_challenge, use_live, updated_at
    FROM question_catalog
    WHERE status = 'approved' OR source_kind = 'static'
    ORDER BY updated_at DESC
  `).all();
}

// 2026-12-05（F1 Codex 02）：公開をやめたお題の番号（既定のお題も、採用したあと非公開にした投稿のお題も）。
// 本文は読まない。投稿のお題は採用してはじめてこの表に入るので、審査前の候補の番号は入らない。
export function readNonApprovedQuestionIds(db) {
  return db.prepare("SELECT question_id FROM question_catalog WHERE status <> 'approved'").all();
}

// 2026-12-31：上限は 1000 から 5000 へ（今は約730行）。古い行が落ちると、無効にした標準のお題が運営の画面で「採用」に見える。
export function readQuestionCatalogForOperations(db) {
  return db.prepare(`
      SELECT q.question_id, q.source_kind, q.source_ref, q.title, q.category, q.choices_json, q.status,
        q.use_challenge, q.use_live, q.created_at, q.updated_at,
        q.quarantined_at, q.quarantine_reason, q.previous_status,
        (SELECT COUNT(*) FROM question_reports r WHERE r.question_id = q.question_id) AS report_count,
        (SELECT MAX(reported_at) FROM question_reports r WHERE r.question_id = q.question_id) AS last_reported_at
      FROM question_catalog q
      ORDER BY q.updated_at DESC
      LIMIT 5000
    `).all();
}

export function readQuestionCatalogReportTarget(db, questionId) {
  return db.prepare(`
    SELECT question_id, source_kind, status
    FROM question_catalog
    WHERE question_id = ?
  `).bind(questionId).first();
}

export function quarantineQuestionCatalogRow(db, quarantinedAt, reason, updatedAt, questionId) {
  return db.prepare(`
      UPDATE question_catalog
      SET previous_status = CASE WHEN status = 'quarantined' THEN previous_status ELSE status END,
        status = 'quarantined', use_challenge = 0, use_live = 0,
        quarantined_at = ?, quarantine_reason = ?, updated_at = ?
      WHERE question_id = ? AND source_kind = 'custom'
    `).bind(quarantinedAt, reason, updatedAt, questionId).run();
}

// 2026-12-04（Astra 見直し07）：採用の公開登録。同じ一括の中で候補がこの番号で採用済みになったときだけ入れ、
// 番号は候補ごとに決まった値なので、同じ候補を2回採用しても公開は1件のまま。
export function approvedQuestionCatalogInsertStatement(db, questionId, sourceRef, title, category, choicesJson, useChallenge, useLive, createdAt, updatedAt, submissionId) {
  return db.prepare(`
      INSERT INTO question_catalog
        (question_id, source_kind, source_ref, title, category, choices_json, status,
          use_challenge, use_live, created_at, updated_at)
      SELECT ?, 'custom', ?, ?, ?, ?, 'approved', ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM question_submissions
        WHERE submission_id = ? AND status = 'approved' AND catalog_id = ?
      )
      ON CONFLICT(question_id) DO NOTHING
    `).bind(questionId, sourceRef, title, category, choicesJson, useChallenge, useLive, createdAt, updatedAt, submissionId, questionId);
}

// 2026-12-31：運営の画面が読んだときの更新時刻（expectedUpdatedAt）と今の行がちがえば保存しない（変わった行は0）。
// 読んだあとに通報で隠れたお題を、開いたままの画面の保存で気づかずに公開へ戻さないため。
// 更新時刻を送ってこない古い画面からは、隠れたお題を公開に戻す保存だけを断る。表にない標準のお題は 0。
const SAVE_ALLOWED = `(question_catalog.updated_at = ? OR (? IS NULL
        AND (question_catalog.status <> 'quarantined' OR ? <> 'approved')))`;

// 運営が公開に戻した時刻を残す（保存と同じ一括の中で、保存より先に流す）。通報はこの時刻より後のものだけを数える。
export function questionReportReviewStatement(db, questionId, status, reviewedAt, expectedUpdatedAt) {
  return db.prepare(`
    INSERT INTO question_report_reviews (question_id, reviewed_at)
    SELECT question_id, ? FROM question_catalog
    WHERE question_id = ? AND status <> 'approved' AND ? = 'approved' AND ${SAVE_ALLOWED}
    ON CONFLICT(question_id) DO UPDATE SET reviewed_at = excluded.reviewed_at
  `).bind(reviewedAt, questionId, status, expectedUpdatedAt, expectedUpdatedAt, status);
}

export function saveQuestionCatalogStatement(db, questionId, sourceKind, sourceRef, title, category, choicesJson, status, useChallenge, useLive, createdAt, updatedAt, expectedUpdatedAt) {
  return db.prepare(`
    INSERT INTO question_catalog
      (question_id, source_kind, source_ref, title, category, choices_json, status,
        use_challenge, use_live, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(question_id) DO UPDATE SET
      source_kind = excluded.source_kind,
      source_ref = excluded.source_ref,
      title = excluded.title,
      category = excluded.category,
      choices_json = excluded.choices_json,
      status = excluded.status,
      use_challenge = excluded.use_challenge,
      use_live = excluded.use_live,
      quarantined_at = CASE WHEN excluded.status = 'quarantined' THEN question_catalog.quarantined_at ELSE NULL END,
      quarantine_reason = CASE WHEN excluded.status = 'quarantined' THEN question_catalog.quarantine_reason ELSE '' END,
      previous_status = CASE WHEN excluded.status = 'quarantined' THEN question_catalog.previous_status ELSE '' END,
      updated_at = excluded.updated_at
    WHERE ${SAVE_ALLOWED}
  `).bind(questionId, sourceKind, sourceRef, title, category, choicesJson, status, useChallenge, useLive, createdAt, updatedAt,
    expectedUpdatedAt, expectedUpdatedAt, status);
}

export function readQuestionCatalogRowForOperations(db, questionId) {
  return db.prepare(`
    SELECT q.question_id, q.source_kind, q.source_ref, q.title, q.category, q.choices_json, q.status,
      q.use_challenge, q.use_live, q.created_at, q.updated_at,
      q.quarantined_at, q.quarantine_reason, q.previous_status,
      (SELECT COUNT(*) FROM question_reports r WHERE r.question_id = q.question_id) AS report_count,
      (SELECT MAX(reported_at) FROM question_reports r WHERE r.question_id = q.question_id) AS last_reported_at
    FROM question_catalog q WHERE q.question_id = ?
  `).bind(questionId).first();
}
