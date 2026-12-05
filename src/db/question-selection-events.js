// 表 question_selection_events（お題の表示とスキップの1回ずつ）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から移した。
// 2026-12-05（F1 Codex 11）：件数の確かめと記録の追加を1つの文にした（同時に届いても上限を超えて受け付けない）。
// 合計への加算（question-selection-stats.js の addQuestionSelectionStatAfterInsert）と同じ一括（batch）で確定する。

export function insertQuestionSelectionEventWithinLimit(db, eventKey, sessionId, deviceHash, ipHash, questionId, mode, event, createdAt, since, ipLimit, deviceLimit) {
  return db.prepare(`
    INSERT OR IGNORE INTO question_selection_events
      (event_key, session_id, device_hash, ip_hash, question_id, mode, event, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM question_selection_events WHERE ip_hash = ? AND created_at > ?) < ?
      AND (SELECT COUNT(*) FROM question_selection_events WHERE device_hash = ? AND created_at > ?) < ?
  `).bind(eventKey, sessionId, deviceHash, ipHash, questionId, mode, event, createdAt, ipHash, since, ipLimit, deviceHash, since, deviceLimit);
}

export function readQuestionSelectionEventKey(db, eventKey) {
  return db.prepare('SELECT event_key FROM question_selection_events WHERE event_key = ?').bind(eventKey).first();
}
