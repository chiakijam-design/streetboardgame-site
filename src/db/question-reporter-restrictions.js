// 表 question_reporter_restrictions（通報した人の制限）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。

export function revokeQuestionReporterRestriction(db, revokedAt, reporterHash) {
  return db.prepare(`
      UPDATE question_reporter_restrictions SET revoked_at = ? WHERE reporter_hash = ?
    `).bind(revokedAt, reporterHash).run();
}

export function saveQuestionReporterRestriction(db, reporterHash, reason, createdAt, expiresAt) {
  return db.prepare(`
    INSERT INTO question_reporter_restrictions
      (reporter_hash, reason, created_at, expires_at, revoked_at)
    VALUES (?, ?, ?, ?, NULL)
    ON CONFLICT(reporter_hash) DO UPDATE SET reason = excluded.reason,
      created_at = excluded.created_at, expires_at = excluded.expires_at, revoked_at = NULL
  `).bind(reporterHash, reason, createdAt, expiresAt).run();
}

export function readActiveQuestionReporterRestriction(db, reporterHash, now) {
  return db.prepare(`
    SELECT reporter_hash FROM question_reporter_restrictions
    WHERE reporter_hash = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)
    LIMIT 1
  `).bind(reporterHash, now).first();
}
