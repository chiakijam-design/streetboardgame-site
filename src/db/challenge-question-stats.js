// 表 challenge_question_stats（お題ごとの遊ばれた回数）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js から文を1文字も変えずに移した。
// 一覧の文は question_catalog も読む（公開中のお題の文だけを返すため）。

export async function recordChallengeQuestionPlays(db, cards, playedAt) {
  const statements = cards.map((card) => db.prepare(`
      INSERT INTO challenge_question_stats
        (question_id, title, category, choices_json, play_count, last_played_at)
      VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT(question_id) DO UPDATE SET
        title = excluded.title,
        category = excluded.category,
        choices_json = excluded.choices_json,
        play_count = challenge_question_stats.play_count + 1,
        last_played_at = excluded.last_played_at
    `).bind(card.id, card.title, card.category, JSON.stringify(card.choices), playedAt));
  await db.batch(statements);
}

export function readPopularChallengeQuestionRows(db, builtInQuestionIdsJson) {
  return db.prepare(`
      SELECT s.question_id, s.play_count, s.last_played_at,
        c.status, c.title AS catalog_title, c.category AS catalog_category, c.choices_json AS catalog_choices
      FROM challenge_question_stats AS s
      LEFT JOIN question_catalog AS c ON c.question_id = s.question_id
      WHERE c.status = 'approved' OR (c.question_id IS NULL AND s.question_id IN (SELECT value FROM json_each(?)))
      ORDER BY play_count DESC, last_played_at DESC
      LIMIT 50
    `).bind(builtInQuestionIdsJson).all();
}
