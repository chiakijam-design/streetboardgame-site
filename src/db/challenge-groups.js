// 表 challenge_group_links（この仲間のクイズ・2026-12-24）の D1 の読み書き。呼ぶ側は src/challenge/groups.js。

// code と同じ仲間のクイズ（自分を除く・期限の切れていないもの・新しい順）
// 2026-12-31：code が別の仲間に入ったあとも、code の仲間として並んだクイズ（group_code = code）は code の一覧に残す
export function readGroupQuizRows(db, code, now, limit) {
  return db.prepare(`
      SELECT l.code, r.creator_name, json_array_length(r.cards_json) AS question_count
      FROM challenge_group_links l JOIN challenge_rooms r ON r.code = l.code
      WHERE (l.group_code = ?1 OR l.group_code = (SELECT group_code FROM challenge_group_links WHERE code = ?1))
        AND l.code <> ?1 AND r.expires_at > ?2
      ORDER BY l.created_at DESC LIMIT ?3
    `).bind(code, now, limit).all();
}

export function readGroupLinkRow(db, code) {
  return db.prepare('SELECT group_code FROM challenge_group_links WHERE code = ?').bind(code).first();
}

// もとのクイズが、すでにだれかの仲間に入っていれば、その仲間に加わる
export function saveGroupLinkRow(db, code, sourceCode, now) {
  return db.prepare(`
      INSERT INTO challenge_group_links (code, group_code, created_at)
      VALUES (?1, COALESCE((SELECT group_code FROM challenge_group_links WHERE code = ?2), ?2), ?3)
      ON CONFLICT(code) DO UPDATE SET group_code = excluded.group_code
    `).bind(code, sourceCode, now).run();
}

export function deleteGroupLinkRow(db, code) {
  return db.prepare('DELETE FROM challenge_group_links WHERE code = ?').bind(code).run();
}
