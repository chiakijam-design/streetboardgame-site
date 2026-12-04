// 表 question_submission_limits（お題を送る1日の上限）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。

export function deleteExpiredQuestionSubmissionLimits(db, now) {
  return db.prepare('DELETE FROM question_submission_limits WHERE expires_at <= ?').bind(now).run();
}

export function readQuestionSubmissionLimit(db, rateKey) {
  return db.prepare('SELECT question_count FROM question_submission_limits WHERE rate_key = ?').bind(rateKey).first();
}

export function addQuestionSubmissionLimit(db, rateKey, questionCount, expiresAt) {
  return db.prepare(`
    INSERT INTO question_submission_limits (rate_key, question_count, expires_at)
    VALUES (?, ?, ?)
    ON CONFLICT(rate_key) DO UPDATE SET
      question_count = question_submission_limits.question_count + excluded.question_count,
      expires_at = excluded.expires_at
  `).bind(rateKey, questionCount, expiresAt).run();
}

// 2026-12-04（Astra 見直し06）：上限の確かめと確保を1つの文で行う（同時に来ても1日の上限を超えない）。
// 変わった行が1なら確保できた、0なら上限に達している。
export function claimQuestionSubmissionLimit(db, rateKey, questionCount, expiresAt, limit) {
  return db.prepare(`
    INSERT INTO question_submission_limits (rate_key, question_count, expires_at)
    SELECT ?, ?, ? WHERE ? <= ?
    ON CONFLICT(rate_key) DO UPDATE SET
      question_count = question_submission_limits.question_count + excluded.question_count,
      expires_at = excluded.expires_at
    WHERE question_submission_limits.question_count + excluded.question_count <= ?
  `).bind(rateKey, questionCount, expiresAt, questionCount, limit, limit).run();
}

// お題の保存に失敗したときに、確保した数を返す。
export function releaseQuestionSubmissionLimit(db, rateKey, questionCount) {
  return db.prepare(`
    UPDATE question_submission_limits SET question_count = MAX(question_count - ?, 0)
    WHERE rate_key = ?
  `).bind(questionCount, rateKey).run();
}
