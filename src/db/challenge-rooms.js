// 表 challenge_rooms（クイズの部屋）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js から文を1文字も変えずに移した。
// 呼ぶ側は src/challenge/api.js（KV の場合の動きは api.js に残る）。

export function insertChallengeRoomRow(db, code, creatorName, cardsJson, answerKeyJson, manageTokenHash, createdAt, expiresAt) {
  return db.prepare(`
      INSERT OR IGNORE INTO challenge_rooms
        (code, creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(code, creatorName, cardsJson, answerKeyJson, manageTokenHash, createdAt, expiresAt).run();
}

// 作った人への「新しく◯人が答えました」（2026-12-24）：クイズごとの、答え終えた人数だけ
export function readCompletedCounts(db, codes, now) {
  return db.prepare(`
      SELECT r.code, r.manage_token_hash,
        (SELECT COUNT(*) FROM challenge_participants p WHERE p.room_code = r.code AND p.completed_at IS NOT NULL) AS completed
      FROM challenge_rooms r WHERE r.code IN (${codes.map(() => '?').join(',')}) AND r.expires_at > ?
    `).bind(...codes, now).all();
}

export function readChallengeRoomRow(db, code) {
  return db.prepare(`
      SELECT creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at
      FROM challenge_rooms WHERE code = ?
    `).bind(code).first();
}
