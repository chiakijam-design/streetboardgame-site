-- 2026-12-05（F1 Gemini 1）：参加者が初めて最後まで答えた時刻。再挑戦しても上書きしない。
-- 「みんなの答え」は答え終えた順に3人ずつまとめて数える。再挑戦で completed_at が新しくなると順番が入れ替わり、
-- 前後の割合の差から後から来た人の答えが分かってしまうので、この変わらない時刻で順番を決める。
-- 足すだけ（既存の行は空のまま。空の行は今までどおり completed_at を使う）。
ALTER TABLE challenge_participants ADD COLUMN first_completed_at INTEGER;
