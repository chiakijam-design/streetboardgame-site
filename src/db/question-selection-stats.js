// 表 question_selection_stats（お題の表示とスキップの数）の D1 の読み書き。2026-12-04（W3）：src/questions/api.js から文を1文字も変えずに移した。
// 公開の一覧と運営の一覧は、文の空白だけが違う同じ問い合わせ（1文字も変えない決まりなので2つのまま）。

export function readQuestionSelectionStats(db) {
  return db.prepare(`
    SELECT question_id, mode, shown_count, skip_count
    FROM question_selection_stats
    WHERE shown_count > 0 OR skip_count > 0
  `).all();
}

export function addQuestionSelectionStat(db, questionId, mode, shownCount, skipCount, lastShownAt, lastSkippedAt) {
  return db.prepare(`
    INSERT INTO question_selection_stats
      (question_id, mode, shown_count, skip_count, last_shown_at, last_skipped_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(question_id, mode) DO UPDATE SET
      shown_count = shown_count + excluded.shown_count,
      skip_count = skip_count + excluded.skip_count,
      last_shown_at = CASE
        WHEN excluded.last_shown_at IS NULL THEN last_shown_at ELSE excluded.last_shown_at END,
      last_skipped_at = CASE
        WHEN excluded.last_skipped_at IS NULL THEN last_skipped_at ELSE excluded.last_skipped_at END
  `).bind(questionId, mode, shownCount, skipCount, lastShownAt, lastSkippedAt).run();
}

export function readQuestionSelectionStatsForOperations(db) {
  return db.prepare(`
      SELECT question_id, mode, shown_count, skip_count
      FROM question_selection_stats
      WHERE shown_count > 0 OR skip_count > 0
    `).all();
}
