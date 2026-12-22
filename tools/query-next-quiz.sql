-- 読み取りだけ・合計だけ。直近30日の部屋のうち、前にできた部屋と問題の並びがまったく同じもの
-- ＝「私のことも当ててみて」から作り終えたクイズの目安（途中で問題を替えた・減らしたものは入らないので、少なめに出る）。
WITH r AS (
  SELECT created_at, (SELECT group_concat(json_extract(value, '$.title'), '|') FROM json_each(cards_json)) AS questions
  FROM challenge_rooms
), f AS (SELECT questions, MIN(created_at) AS first_at FROM r GROUP BY questions)
SELECT date(r.created_at / 1000.0, 'unixepoch', '+9 hours', '-6 days', 'weekday 1') AS week_start_jst,
  COUNT(*) AS rooms, SUM(CASE WHEN r.created_at > f.first_at THEN 1 ELSE 0 END) AS same_questions_as_earlier
FROM r JOIN f ON f.questions = r.questions GROUP BY week_start_jst ORDER BY week_start_jst;
