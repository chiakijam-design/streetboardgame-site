// 2026-12-04（Astra 見直し18）：クイズの画面（challenge_game.js）とサーバー（src/challenge/api.js）が同じ値を使う決まり。
// 起動の処理は入れない（どちらから読んでも、画面の起動や D1 の読み書きはついてこない）。値は前と同じ。
export { MAX_QUIZ_QUESTIONS } from './length.js';

// 結果を理解度ボードへ自動で載せる方式の名前。画面が「自動で載る」と知らせる条件と、サーバーが受け付ける方式は同じ値。
export const AUTOMATIC_BOARD_POLICY = 'auto-best-v1';
