// 表 question_submissions（送られたお題）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。
// 運営の一覧の文は question_submission_flags も読む。送るときの一括（question_submission_flags といっしょ）は api.js の batch のまま。

export function questionSubmissionInsertStatement(db, submissionId, sourceMode, sourceQuestionId, title, choicesJson, submittedAt, ipHash) {
  return db.prepare(`
      INSERT INTO question_submissions
        (submission_id, source_mode, source_question_id, title, choices_json, status, submitted_at, ip_hash)
      VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
    `).bind(submissionId, sourceMode, sourceQuestionId, title, choicesJson, submittedAt, ipHash);
}

export function readPendingQuestionSubmissionsPage(db, limit, offset) {
  return db.prepare(`
      SELECT s.submission_id, s.source_mode, s.source_question_id, s.title, s.choices_json, s.status,
        s.submitted_at, s.reviewed_at, s.review_note, s.catalog_id, f.flags_json
      FROM question_submissions s
      LEFT JOIN question_submission_flags f ON f.submission_id = s.submission_id
      WHERE s.status = 'pending'
      ORDER BY s.submitted_at DESC, s.submission_id DESC
      LIMIT ? OFFSET ?
    `).bind(limit, offset).all();
}

export function readQuestionSubmissionsForOperations(db) {
  return db.prepare(`
      SELECT s.submission_id, s.source_mode, s.source_question_id, s.title, s.choices_json, s.status,
        s.submitted_at, s.reviewed_at, s.review_note, s.catalog_id, f.flags_json
      FROM question_submissions s
      LEFT JOIN question_submission_flags f ON f.submission_id = s.submission_id
      ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.submitted_at DESC
      LIMIT 500
    `).all();
}

export function countPendingQuestionSubmissions(db) {
  return db.prepare("SELECT COUNT(*) AS total FROM question_submissions WHERE status = 'pending'").first();
}

export function readQuestionSubmissionForReview(db, submissionId) {
  return db.prepare(`
    SELECT submission_id, source_mode, source_question_id, title, choices_json, status
    FROM question_submissions WHERE submission_id = ?
  `).bind(submissionId).first();
}

// 2026-12-04（Astra 見直し07）：まだ審査していない候補だけを審査済みにする（別のタブ・再送で二重に決めない）。
export function questionSubmissionReviewStatement(db, status, reviewedAt, reviewNote, catalogId, submissionId) {
  return db.prepare(`
    UPDATE question_submissions
    SET status = ?, reviewed_at = ?, review_note = ?, catalog_id = ?
    WHERE submission_id = ? AND status = 'pending'
  `).bind(status, reviewedAt, reviewNote, catalogId, submissionId);
}
