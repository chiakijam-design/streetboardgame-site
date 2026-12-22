// 2026-12-22（見直し ③9・③10）：名前と短い文を決まった長さに切る決まり。画面とサーバーが同じものを使う。
const NAME_LIMIT = 12;

// 文字数で切ったとき、絵文字の途中で切れた半端な片割れ（「�」になる）を残さない。長さの数え方（UTF-16）は前と同じ。
export function clipText(value, limit) {
  let text = String(value ?? '').slice(0, limit);
  // 切れ目：後ろ半分をなくした片割れと、つなぎの印だけが残ったものを落とす
  if (/[\ud800-\udbff]$/.test(text)) text = text.slice(0, -1);
  return text.replace(/\u200d+$/, '');
}

// 目に見える文字があるか。空白・制御・幅のない文字・ハングルの埋め草・点字の空白だけのものは「ない」とみなす。
export function hasVisibleText(value) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(String(value ?? '').replace(/[\u115f\u1160\u3164\uffa0\u2800]/g, ''));
}

// 表示名。改行などの制御文字と、文字の向きを変える見えない印を外し、見える文字がなければ空にする（呼ぶ側で「名前を入力してください」）。
export function cleanPlayerName(value) {
  const text = clipText(String(value ?? '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim(), NAME_LIMIT);
  return hasVisibleText(text) ? text : '';
}
