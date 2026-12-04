// 表 question_selection_events（お題の表示とスキップの1回ずつ）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。

export function countRecentQuestionSelectionEventsByIp(db, ipHash, since) {
  return db.prepare(`
    SELECT COUNT(*) AS count FROM question_selection_events
    WHERE ip_hash = ? AND created_at > ?
  `).bind(ipHash, since).first();
}

export function countRecentQuestionSelectionEventsByDevice(db, deviceHash, since) {
  return db.prepare(`
    SELECT COUNT(*) AS count FROM question_selection_events
    WHERE device_hash = ? AND created_at > ?
  `).bind(deviceHash, since).first();
}

export function insertQuestionSelectionEvent(db, eventKey, sessionId, deviceHash, ipHash, questionId, mode, event, createdAt) {
  return db.prepare(`
    INSERT OR IGNORE INTO question_selection_events
      (event_key, session_id, device_hash, ip_hash, question_id, mode, event, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(eventKey, sessionId, deviceHash, ipHash, questionId, mode, event, createdAt).run();
}
