// 1人で遊べる「みんなの答え当て」（2026-12-24 本人 OK・改善案8）の、出すお題の決まり。
// - 数字は「みんなの答え」の集計（src/generated/answer-stats.js）と同じ。1位と2位の差が3ポイント以上あるお題だけ（どちらが1位か言い切れるもの）。
// - 毎日、日本時間の0時に3問が入れかわる。同じお題は、ひと回りするまで出ない。だれが開いても同じ3問。
export const DAILY_COUNT = 3;
export const MIN_GAP = 3;

export function dailyQuestions(stats) {
  return Object.entries(stats)
    .filter(([, [, , top]]) => top[0][1] - (top[1]?.[1] ?? 0) >= MIN_GAP)
    .map(([id, [title, , top, hit, choices]]) => ({ id, title, top, hit, choices }))
    .sort((a, b) => order(a.id) - order(b.id) || (a.id < b.id ? -1 : 1));
}

// 分野がかたよらないように、番号から決めた順に並べる
function order(id) {
  let value = 2166136261;
  for (const char of id) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return value;
}

export function japanDay(now = Date.now()) {
  return Math.floor((Number(now) + 9 * 3600000) / 86400000);
}

export function pickDaily(questions, day) {
  const size = Math.min(DAILY_COUNT, questions.length);
  return Array.from({ length: size }, (_, index) => questions[(((day * DAILY_COUNT + index) % questions.length) + questions.length) % questions.length]);
}
