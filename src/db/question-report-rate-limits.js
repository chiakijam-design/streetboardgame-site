// 表 question_report_rate_limits（通報の回数の枠）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。

export function deleteExpiredQuestionReportRateLimits(db, now) {
  return db.prepare('DELETE FROM question_report_rate_limits WHERE expires_at <= ?').bind(now).run();
}

export function readQuestionReportRateLimit(db, rateKey) {
  return db.prepare(`
    SELECT report_count FROM question_report_rate_limits WHERE rate_key = ?
  `).bind(rateKey).first();
}

export function addQuestionReportRateLimit(db, rateKey, windowStart, expiresAt) {
  return db.prepare(`
    INSERT INTO question_report_rate_limits (rate_key, window_start, report_count, expires_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(rate_key) DO UPDATE SET report_count = report_count + 1
  `).bind(rateKey, windowStart, expiresAt).run();
}
