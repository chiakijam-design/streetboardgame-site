// 表 challenge_rooms（クイズの部屋）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js から文を1文字も変えずに移した。
// 呼ぶ側は src/challenge/api.js（KV の場合の動きは api.js に残る）。

export function insertChallengeRoomRow(db, code, creatorName, cardsJson, answerKeyJson, manageTokenHash, createdAt, expiresAt) {
  return db.prepare(`
      INSERT OR IGNORE INTO challenge_rooms
        (code, creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(code, creatorName, cardsJson, answerKeyJson, manageTokenHash, createdAt, expiresAt).run();
}

export function readChallengeRoomRow(db, code) {
  return db.prepare(`
      SELECT creator_name, cards_json, answer_key_json, manage_token_hash, created_at, expires_at
      FROM challenge_rooms WHERE code = ?
    `).bind(code).first();
}
