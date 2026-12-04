// 表 question_catalog（お題の一覧）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js・src/questions/api.js から文を1文字も変えずに移した。

export function readQuestionCatalogRowsForPlays(db, ids) {
  return db.prepare(`
      SELECT question_id, status, title AS catalog_title, category AS catalog_category, choices_json AS catalog_choices
      FROM question_catalog WHERE question_id IN (${ids.map(() => '?').join(', ')})
    `).bind(...ids).all();
}
