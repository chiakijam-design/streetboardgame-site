// クイズの画面：文言の読み出し（HTML の文字の置きかえ・問題の数の入った文・エラーの文・画面の題・称号と共有の文）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。
import { shareHashtag } from '../i18n/qr-cta-copy.js';
import { challengeCopy } from '../i18n/challenge-copy.js';
import { isPerfectResult, perfectTitle } from '../challenge/perfect.js';
import { getChallengeResultTier, getChallengeResultTierEnglish } from '../challenge/result.js';
import { isEnglish, languagePrefix, currentLocale, translateText } from '../i18n/runtime.js';
import { QUESTION_COUNT, state } from '../../challenge_game.js';

export { escapeHtml, numberedCopy, localizedResultTier, setScreenTitle, resultShareText, errorMessage };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[character]));
}

// 2026-11-21 (Codex review #19): a one-question quiz reads in the singular in languages that
// inflect the noun (the translated text is written for 10 questions).
const SINGULAR_FIXES = {
  en: [[/\bthe same 1 questions\b/gi, 'the same question'], [/\b1 questions\b/g, '1 question'], [/\ball 1 answers\b/gi, 'the answer'], [/\b1 answers\b/g, '1 answer']],
  es: [[/\blas mismas 1 preguntas\b/gi, 'la misma pregunta'], [/\blas 1 preguntas\b/gi, 'la pregunta'], [/\b1 preguntas\b/g, '1 pregunta'], [/\b1 respuestas\b/g, '1 respuesta']],
  pt: [[/\bas mesmas 1 perguntas\b/gi, 'a mesma pergunta'], [/\bàs 1 perguntas\b/gi, 'à pergunta'], [/\bas 1 perguntas\b/gi, 'a pergunta'], [/\b1 perguntas\b/g, '1 pergunta'], [/\b1 respostas\b/g, '1 resposta']],
  fr: [[/\b1 questions\b/g, '1 question'], [/\b1 réponses\b/g, '1 réponse']],
  de: [[/\b1 Fragen\b/g, '1 Frage'], [/\b1 Antworten\b/g, '1 Antwort']],
  it: [[/\b1 domande\b/g, '1 domanda'], [/\b1 risposte\b/g, '1 risposta']],
};
function numberedCopy(source, count) {
  const text = translateText(source).replaceAll('10', String(count));
  if (Number(count) !== 1) return text;
  return (SINGULAR_FIXES[currentLocale] || []).reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text);
}

function localizedResultTier(result) {
  const total = result.answers.length;
  const tier = isEnglish ? getChallengeResultTierEnglish(result.score, total) : getChallengeResultTier(result.score, total);
  // ja/en show the 4-line comment; other locales keep the translated 2-line message.
  const message = ['ja', 'en'].includes(currentLocale) && tier.messageLong ? tier.messageLong : tier.message;
  const base = total < QUESTION_COUNT ? { ...tier, message: challengeCopy(currentLocale, 'talk') } : { ...tier, message };
  return isPerfectResult(result)
    ? { ...base, title: perfectTitle(result.creatorName, currentLocale), baseTitle: tier.title, perfect: true }
    : base;
}

// 2026-11-22（Gemini 見直し15）：日英以外は、日本語の題の訳があるときだけ使う（なければページに最初から入っているその言語の題を残す）
function setScreenTitle(english, japanese) {
  if (currentLocale === 'ja') { document.title = japanese; return; }
  if (currentLocale === 'en') { document.title = english; return; }
  const translated = translateText(japanese);
  if (translated && translated !== japanese) document.title = translated;
}

function resultShareText({ includeUrl = true } = {}) {
  const tier = localizedResultTier(state.result);
  const shareUrl = `${location.origin}${languagePrefix}/challenge?room=${state.result.code}`;
  const lines = isEnglish
    ? [
        `I guessed ${state.result.creatorName}’s answers!`,
        numberedCopy('Which ones matched? Check the answers and try the same 10 questions.', state.result.answers.length),
        `My title: “${translateText(tier.title)}”`,
        shareHashtag(currentLocale),
      ]
    : [
        `${state.result.creatorName}の「わたし理解度診断」で答えを予想してみた📒`,
        'どこが当たった？答え合わせしてみて👇',
        `称号は「${tier.title}」`,
        '#わたちゃん',
      ];
  // 2026-11-21 (Codex review #22): the score goes into the share text only when the person ticks it.
  if (document.getElementById('result-share-include-score')?.checked) {
    lines.splice(1, 0, numberedCopy('{0}/10問 正解', state.result.answers.length).replace('{0}', String(state.result.score)));
  }
  if (includeUrl) {
    lines.push(
      numberedCopy(isEnglish ? 'Try the same 10 questions here:' : '同じ10問に挑戦するURLはこちら👇', state.result.answers.length),
      shareUrl,
    );
  }
  return lines.map((line) => translateText(line)).join('\n');
}

function errorMessage(code) {
  return ({
    'name-required': '名前を入力してください。',
    'room-full': 'このクイズは上限の50人に達しました。',
    'room-not-found': 'クイズが見つからないか、有効期限が切れています。',
    'questions-unavailable': '問題データを読み込めませんでした。',
    'question-catalog-unavailable': '問題データを読み込めませんでした。', // 2026-11-22（Gemini 見直し32）：汎用の通信エラーにしない
    'question-incomplete': '問題文と5つの選択肢をすべて入力してください。',
    'participant-forbidden': '参加情報を確認できません。もう一度URLを開いてください。',
    'answers-already-submitted': 'この参加者の回答はすでに確定しています。',
    'answers-not-submitted': '10問の回答が完了していません。',
    'ranking-registration-failed': '結果を理解度ボードへ載せられませんでした。',
    'ranking-unregistration-failed': '結果を理解度ボードから外せませんでした。',
    'retry-failed': '再挑戦を開始できませんでした。',
    'manage-forbidden': '主催者用URLを確認できません。',
    'draft-not-found': '途中保存データが見つかりません。',
    'draft-question-replaced': '使えなくなったお題を、別のお題に入れ替えました。この問題の答えを選び直してください。',
    'question-hidden': '使えなくなったお題が入っています。ページを読み込み直して、お題を入れ替えてください。',
    'copy-failed': '自動コピーできませんでした。URL欄を長押ししてコピーしてください。',
    'library-failed': '人気のお題を読み込めませんでした。',
    'question-report-reason-required': '通報理由を選んでください。',
    'question-report-not-available': 'このお題は通報対象ではないか、すでに非公開です。',
    'question-report-failed': '通報を送信できませんでした。時間をおいてもう一度お試しください。',
  })[code] || '通信に失敗しました。時間をおいてもう一度お試しください。';
}
