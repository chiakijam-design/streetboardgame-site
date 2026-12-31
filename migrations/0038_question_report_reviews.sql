-- 2026-12-31：運営が、通報で隠れた（または止めていた）お題を公開に戻した時刻。通報の数は、この時刻より後に届いた分だけを数える。
-- 足すだけで、既存の表は変えない。サーバーも同じ文（CREATE TABLE IF NOT EXISTS）で用意するので、当てる順番はどちらが先でもよい。
CREATE TABLE IF NOT EXISTS question_report_reviews (
  question_id TEXT PRIMARY KEY,
  reviewed_at INTEGER NOT NULL
);
