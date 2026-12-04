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

// 2026-12-04（Astra 見直し06）：上限の確かめと1回分の確保を1つの文で行う（同時に来ても上限を超えない）。
// 変わった行が1なら確保できた、0なら上限に達している。
export function claimQuestionReportRateLimit(db, rateKey, windowStart, expiresAt, limit) {
  return db.prepare(`
    INSERT INTO question_report_rate_limits (rate_key, window_start, report_count, expires_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(rate_key) DO UPDATE SET report_count = report_count + 1
    WHERE question_report_rate_limits.report_count < ?
  `).bind(rateKey, windowStart, expiresAt, limit).run();
}

// 通報の保存に失敗したときに、確保した1回分を返す。
export function releaseQuestionReportRateLimit(db, rateKey) {
  return db.prepare(`
    UPDATE question_report_rate_limits SET report_count = report_count - 1
    WHERE rate_key = ? AND report_count > 0
  `).bind(rateKey).run();
}
