// 表 question_reports（お題の通報）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。
// 運営の一覧の文は question_reporter_restrictions も読む。

export function insertQuestionReport(db, reportId, questionId, reason, detail, reportedAt, ipHash) {
  return db.prepare(`
    INSERT OR IGNORE INTO question_reports
      (report_id, question_id, reason, detail, reported_at, ip_hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(reportId, questionId, reason, detail, reportedAt, ipHash).run();
}

// 2026-12-31：運営が公開に戻したあとに届いた通報だけを数える（前は、見直しずみの古い通報でまた隠れていた）。
export function countQuestionReports(db, questionId) {
  return db.prepare(`
    SELECT COUNT(DISTINCT ip_hash) AS report_count,
      SUM(CASE WHEN reason IN ('personal-information','sexual-content','bullying','discrimination') THEN 1 ELSE 0 END) AS serious_count
    FROM question_reports WHERE question_id = ?1
      AND reported_at > COALESCE((SELECT reviewed_at FROM question_report_reviews WHERE question_id = ?1), 0)
  `).bind(questionId).first();
}

export function readQuestionReportsForOperations(db, now) {
  return db.prepare(`
    SELECT r.report_id, r.question_id, r.reason, r.detail, r.reported_at, r.ip_hash,
      CASE WHEN x.reporter_hash IS NULL OR x.revoked_at IS NOT NULL
        OR (x.expires_at IS NOT NULL AND x.expires_at <= ?) THEN 0 ELSE 1 END AS reporter_restricted
    FROM question_reports r
    LEFT JOIN question_reporter_restrictions x ON x.reporter_hash = r.ip_hash
    ORDER BY r.reported_at DESC
    LIMIT 500
  `).bind(now).all();
}
