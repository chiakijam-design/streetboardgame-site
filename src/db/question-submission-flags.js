// 表 question_submission_flags（送られたお題の重点審査の印）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。

export function questionSubmissionFlagsInsertStatement(db, submissionId, flagsJson, createdAt) {
  return db.prepare(`
        INSERT INTO question_submission_flags (submission_id, flags_json, created_at)
        VALUES (?, ?, ?)
      `).bind(submissionId, flagsJson, createdAt);
}
