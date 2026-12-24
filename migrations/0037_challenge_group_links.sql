-- 2026-12-24（本人 OK・改善案10）：答えた人が自分で作ったクイズを、同じ仲間の理解度ボードに並べるための表。
-- 作った人が「この仲間に見せる」を押したクイズだけが入る。名前・答え・鍵は入れない（名前は challenge_rooms から引く）。
-- group_code は、仲間のもとになったクイズの番号。期限が切れたクイズの行は、部屋と一緒に消す（src/privacy/cleanup.js）。
CREATE TABLE IF NOT EXISTS challenge_group_links (
  code TEXT PRIMARY KEY,
  group_code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_challenge_group_links_group ON challenge_group_links (group_code, created_at);
