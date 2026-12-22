// 英語の昔の表示の言いかえのうち、数や名前が入る文の決まり（正規表現）。表（src/i18n/legacy-ui-text.js）にないときに使う。
// 2026-12-04（作り直し W4）：src/i18n/legacy-copy.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。

export function translatePattern(text) {
  let match = text.match(/^Q(\d+)\/10$/);
  if (match) return `Q${match[1]}/10`;
  match = text.match(/^全10問中(\d+)問目$/);
  if (match) return `Question ${match[1]} of 10`;
  match = text.match(/^(\d+)問目、全10問$/);
  if (match) return `Question ${match[1]} of 10`;
  match = text.match(/^(\d+)\/10問 正解$/);
  if (match) return `${match[1]}/10 correct`;
  match = text.match(/^(\d+)\/10問を表示$/);
  if (match) return `Show ${match[1]}/10`;
  match = text.match(/^(\d+)\/10問一致$/);
  if (match) return `${match[1]}/10 matched`;
  match = text.match(/^(\d+)問正解$/);
  if (match) return `${match[1]} correct`;
  match = text.match(/^(\d+)人$/);
  if (match) return `${match[1]} players`;
  match = text.match(/^(.+)さん、参加できました。画面は自動で切り替わります。$/);
  if (match) return `${match[1]}, you’re in. This screen will update automatically.`;
  match = text.match(/^(.+)さんのクイズを作成$/);
  if (match) return `Create ${match[1]}’s quiz`;
  match = text.match(/^(.+)さんのクイズ$/);
  if (match) return `${match[1]}’s quiz`;
  match = text.match(/^(.+)さんの答えを予想$/);
  if (match) return `Guess ${match[1]}’s answers`;
  match = text.match(/^(.+)さんの理解度診断$/);
  if (match) return `How well do you know ${match[1]}?`;
  match = text.match(/^(.+)さんのクイズを共有し、参加状況と一人ずつの回答を確認できます。$/);
  if (match) return `Share ${match[1]}’s quiz and review participation and individual responses.`;
  match = text.match(/^(.+)さんの理解度診断ができました！$/);
  if (match) return `${match[1]}’s “Know Me” quiz is ready!`;
  match = text.match(/^(.+)の「わたし理解度診断」ができました！$/);
  if (match) return `${match[1]}’s “Know Me” quiz is ready!`;
  match = text.match(/^(.+)さんからの挑戦$/);
  if (match) return `${match[1]} challenged you`;
  match = text.match(/^(\d+)人が回答済み ／ 上限(\d+)人$/);
  if (match) return `${match[1]} answered / limit ${match[2]}`;
  match = text.match(/^(.+)さんの結果画像$/);
  if (match) return `${match[1]}’s result image`;
  match = text.match(/^(.+)さんの(.+)さん理解度、(\d+)\/10問正解、称号は(.+)$/);
  if (match) return `${match[1]} scored ${match[3]}/10 on ${match[2]}’s quiz and earned ${match[4]}.`;
  match = text.match(/^(.+)さんの(.+)さん理解度、(\d+)\/(\d)問正解、称号は(.+)$/); // 2026-12-22（見直し ③3）：1〜9問のクイズの結果画像
  if (match) return `${match[1]} scored ${match[3]}/${match[4]} on ${match[2]}’s quiz and earned ${match[5]}.`;
  match = text.match(/^(.+)さんの(.+)さん理解度、(.+)、称号は(.+)$/);
  if (match) return `${match[1]}’s ${match[2]} understanding result: ${match[3]}, title ${match[4]}.`;
  match = text.match(/^(.+)を正解に選ぶ$/);
  if (match) return `Choose ${match[1]} as your answer`;
  match = text.match(/^(.+)を予想する$/);
  if (match) return `Guess ${match[1]}`;
  match = text.match(/^(.+)を選ぶ$/);
  if (match) return `Guess ${match[1]}`;
  match = text.match(/^参加者(\d+)人$/);
  if (match) return `${match[1]} players`;
  match = text.match(/^回答済み(\d+)人$/);
  if (match) return `${match[1]} answered`;
  match = text.match(/^(\d+)人回答済み ／ (\d+)人参加 ／ 上限(\d+)人$/);
  if (match) return `${match[1]} answered / ${match[2]} joined / limit ${match[3]}`;
  match = text.match(/^掲載候補として(\d+)問を運営へ送信しました。承認されるまで公開ライブラリには追加されません。$/);
  if (match) return `${match[1]} candidate questions were sent for review. They will not appear in the public library unless approved.`;
  match = text.match(/^回答を締め切ってQ(\d+)へ$/);
  if (match) return `Close voting and go to Q${match[1]}`;
  match = text.match(/^Q(\d+)\/10から再開できます。この端末だけに保存されています。$/);
  if (match) return `Resume from Q${match[1]}/10. This draft is saved only on this device.`;
  // 2026-12-22（見直し B2）：1〜9問のクイズの途中保存（上の「/10」の行は、訳のデータに残す文を選ぶ組み立ても見ているので残す）
  match = text.match(/^Q(\d+)\/(\d)から再開できます。この端末だけに保存されています。$/);
  if (match) return `Resume from Q${match[1]}/${match[2]}. This draft is saved only on this device.`;
  return text;
}
