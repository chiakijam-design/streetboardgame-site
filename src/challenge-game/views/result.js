// クイズの画面：結果の画面と演出（答え合わせの順の表示・満点のお祝い）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { boardCopy } from '../../i18n/challenge-board-copy.js';
import { jaPhraseHtml, jaPhraseLabel } from '../../i18n/question-consent-copy.js';
import { challengeCopy } from '../../i18n/challenge-copy.js';
import { challengeResultCopy } from '../../i18n/challenge-result-copy.js';
import { resultShareMarkup, shareResult, tagSharePayload, RESULT_SHARE_PRIMARY } from '../../platform/resultShare.js';
import { launchConfetti, playFanfare, showPerfectSharePopup } from '../../challenge/perfect.js';
import { localizedQuestionCard } from '../../i18n/display-copy.js';
import { themeForCards } from '../../challenge/theme-packs.js';
import { getChallengeReviewLines, getChallengeReviewLinesEnglish } from '../../challenge/result.js';
import { isEnglish, languagePrefix, currentLocale, translateText } from '../../i18n/runtime.js';
import { trackAnalyticsEvent } from '../../analytics/events.js';
import { COLORS, QUESTION_COUNT, app, state } from '../../../challenge_game.js';
import { dailyResultAttempt } from '../actions/participant.js';
import { escapeHtml, numberedCopy, localizedResultTier, errorMessage } from '../copy.js';
import { trackShareButtonPress } from '../analytics.js';
import { resultSharePayload } from '../result-image.js';
import { errorView } from './common.js';
import { understandingBoard } from './board.js';
import { groupListView } from './group.js';

export { resultView, stopResultFeedbackSequence, startResultFeedbackSequence, shownResultKey, celebratePerfectResult, stopPerfectCelebration };

let resultFeedbackKey = '';

let resultFeedbackObserver = null;
let resultFeedbackTimer = 0;
let resultFeedbackQueue = [];
let resultFeedbackBusy = false;

// 2026-12-22（本人の決定）：順番は10月（11/02 より前）の形。答え合わせを読み終えた直後に、大きなボタン「私のことも当ててみて」1つ → シェア。
// 2択に分けない・場所を動かさない（11/02 に動かしたら、押す率が 16〜26% から 3〜9% に落ちた）。答え合わせの欄（details）は閉じられるので、その外に置く。
// 10月より後に足した欄（みんなの答え・答え合わせのコツ）はボタンの下。新しい欄も、ボタンより上に足さない。
function resultView() {
  const result = state.result;
  if (!result) return errorView();
  const tier = localizedResultTier(result);
  const displayResult = isEnglish ? { ...result, answers: result.answers.map((answer) => ({ ...answer, card: localizedQuestionCard(answer.card, translateText) })) } : result;
  const reviewLines = isEnglish ? getChallengeReviewLinesEnglish(displayResult, currentLocale).map((line, index) => index === 0 ? line.replace(`“${tier.title}”`, () => `“${translateText(tier.title)}”`) : line) : getChallengeReviewLines(result);
  if (result.answers.length < QUESTION_COUNT) reviewLines[3] = `${reviewLines[3]} — ${challengeCopy(currentLocale, 'talk')}`;
  if (tier.perfect) {
    reviewLines[0] = reviewLines[0].replace(`「${tier.baseTitle}」`, () => `「${tier.title}」`)
      .replace(`“${tier.baseTitle}”`, () => `“${tier.title}”`).replace(`“${translateText(tier.baseTitle)}”`, () => `“${tier.title}”`);
  }
  return `
    <section class="challenge-result-image-section" aria-labelledby="challenge-result-score-title">
      <h1 id="challenge-result-score-title" class="challenge-result-visually-hidden">${result.score}/${result.answers.length}問 正解</h1>
      ${state.resultImageUrl
        ? `<img class="challenge-result-image" data-testid="challenge-result-image"
            src="${state.resultImageUrl}" width="1080" height="1350"
            alt="${escapeHtml(result.participant.name)}さんの${escapeHtml(result.creatorName)}さん${(currentLocale === 'ja' && themeForCards(result.answers.map(({ card }) => card))?.word) || '理解度'}、${result.score}/${result.answers.length}問正解、称号は${escapeHtml(isEnglish ? translateText(tier.title) : tier.title)}">`
        : `<div class="challenge-result-image-loading" role="status">
            ${state.resultImageError ? escapeHtml(state.resultImageError) : '名前と称号入りの結果画像を準備しています…'}
          </div>`}
      <p class="challenge-note challenge-note-on-color">画像はこの端末内で作成します。入力した名前や回答画像をサーバーへ追加保存しません。</p>
      <a class="challenge-secondary" href="#challenge-result-share" data-testid="jump-to-result-share">この結果をシェアしよう</a>
    </section>
    ${state.error ? `<p class="challenge-error" role="alert">${escapeHtml(errorMessage(state.error))}</p>` : ''}
    ${understandingBoard(state.ranking, result.answers.length)}
    <details class="challenge-result-details" data-testid="challenge-result-details"${state.resultDetailsOpen ? ' open' : ''}>
      <summary><span class="challenge-result-details-show">${escapeHtml(challengeResultCopy(currentLocale, 'details'))}</span><span class="challenge-result-details-hide">${escapeHtml(challengeResultCopy(currentLocale, 'close'))}</span></summary>
    <section class="challenge-panel">
      <span class="challenge-section-label">ANSWER CHECK</span>
      <h2>どこが当たった？</h2>
      <div class="challenge-results" data-result-feedback-sequence>
        ${result.answers.map((answer, index) => `
          <article class="challenge-result ${answer.match ? 'is-correct' : ''}"
            data-result-answer="${index}" data-result-feedback="${answer.match ? 'correct' : 'incorrect'}">
            <header><b>Q${index + 1} ${escapeHtml(translateText(answer.card.title))}</b><span>${answer.match ? '当たり' : 'ハズレ'}</span></header>
            <p>あなた：<i style="background:${COLORS[answer.selected]}"></i>${escapeHtml(answer.card.choices[answer.selected])}</p>
            <p>正解：<i style="background:${COLORS[answer.correct]}"></i>${escapeHtml(answer.card.choices[answer.correct])}</p>
          </article>
        `).join('')}
      </div>
      <section class="challenge-ai-review" data-testid="challenge-ai-review" aria-labelledby="challenge-ai-review-title">
        <span class="challenge-section-label">REVIEW</span>
        <h2 id="challenge-ai-review-title">答え合わせレポート</h2>
        <p class="challenge-ai-review-lead">${escapeHtml(numberedCopy('10問の一致・すれ違いから作成', result.answers.length))}</p>
        <div>
          ${reviewLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
        </div>
        <small>回答内容をもとに用意された文章から総評を作成しています。</small>
      </section>
    </section>
    </details>
    <section class="challenge-panel">
      <section class="challenge-role-swap" data-testid="challenge-role-swap" aria-labelledby="challenge-next-title">
        <span class="challenge-section-label">おすすめ</span>
        <h2 id="challenge-next-title">次は、あなたが出題者</h2>
        <button class="challenge-primary" data-action="swap-roles">${escapeHtml(challengeCopy(currentLocale, 'swap'))}</button>
        <p>${escapeHtml(numberedCopy('同じ10問で、今度は私が出題する', result.answers.length))}</p>
        <p>問題と選択肢だけ引き継ぎます。元の出題者の正解は引き継がれません。</p>
      </section>
      <div class="challenge-result-share-wrap">
        <section class="challenge-result-share" id="challenge-result-share" data-testid="challenge-result-share"
          aria-labelledby="challenge-result-share-title">
          <span class="challenge-section-label">SHARE YOUR RESULT</span>
          <h2 id="challenge-result-share-title"${jaPhraseLabel(currentLocale, 'この結果、友達に伝えよう')}>${jaPhraseHtml(currentLocale, 'この結果、友達に伝えよう')}</h2>
          ${resultShareMarkup({ locale: currentLocale, translate: translateText, escape: escapeHtml, ready: Boolean(state.resultImageUrl), primary: RESULT_SHARE_PRIMARY.result })}

        </section>
      </div>
    </section>
    ${answerCrowdSection(result)}
    ${groupListView()}
    <section class="challenge-panel">
      <button class="challenge-secondary" data-action="retry-challenge">もう一度、答えを予想する</button>
      <p class="challenge-result-retry-note">${escapeHtml(result.participant?.rankingParticipating ? boardCopy(currentLocale, 'rule') : boardCopy(currentLocale, 'legacy'))}</p>
      <!-- 2026-11-27（Codex 見直し 11/26 ①-7）：再挑戦を始めると、前回の答えは出題者の回答管理から消える（途中でやめても）。先に知らせる -->
      <p class="challenge-note" data-testid="retry-clears-answers">${escapeHtml(translateText('もう一度答えはじめると、前回の答えは出題者の回答管理に表示されなくなります。'))}</p>
      <button class="challenge-secondary" data-action="next-person">この端末で別の人が答える</button>
      <a class="challenge-secondary" data-action="start-fresh-quiz" href="${languagePrefix}/challenge">新しいお題で作る</a>
      <a class="challenge-secondary" href="/challenge/ranking?room=${result.code}">理解度ボードを見る</a>
      <a class="challenge-secondary" href="/">トップへ戻る</a>
    </section>
  `;
}

// 2026-12-03 (Astra #2-4): right after the answer check, one question to keep talking and the "answer check tips" article.
// 2026-12-05 (owner): English shows the same kind of line, linking to its own article (Astra 12/04 #30).
// Only languages with such an article show it (Japanese and English); the others show nothing here.
// Each line is written in its own language, so it does not go through the translation catalog.
const ANSWER_CHECK_GUIDE = Object.freeze({
  ja: ['外れた問題は「なんでそっちを選んだの？」と理由をひと言だけ聞くと、話が広がります。', '/guide/kind-questions-and-answer-check', '答え合わせのコツを読む'],
  en: ['For an answer someone missed, just ask “Why did you pick that one?” — one short question keeps the conversation going. ', '/en/guide/after-the-reveal-conversation-ideas', 'What to talk about after the reveal'],
});
function answerCheckGuideLink() {
  const guide = ANSWER_CHECK_GUIDE[currentLocale];
  if (!guide) return '';
  return `<p class="challenge-note" data-testid="answer-check-guide">${escapeHtml(guide[0])}<a href="${guide[1]}">${escapeHtml(guide[2])}</a></p>`;
}

// Respondents see aggregated choice shares only when the server returns them
// (3 or more completed answers); individual answers are never sent.
// 2026-12-22（本人の決定・10月の形）：前は1問ごとの答え合わせの中にあり、作る入口を下へ押していた。シェアの下の1つの欄にまとめる。
function answerCrowdSection(result) {
  const crowd = result.answers.map((_, index) => answerCrowdView(result, index)).join('');
  const content = `${crowd ? `<h2>みんなの答え</h2><div class="challenge-crowd-list">${crowd}</div>` : answerCrowdWaitView(result)}${answerCheckGuideLink()}`;
  return content ? `<section class="challenge-panel challenge-result-crowd-panel" data-testid="challenge-result-crowd-panel">${content}</section>` : '';
}

function answerCrowdView(result, index) {
  const question = result.answerStats?.questions?.[index];
  const answer = result.answers[index];
  if (!question || !question.total || !answer) return '';
  return `<div class="challenge-result-crowd" data-testid="challenge-result-crowd">
    <b class="challenge-result-crowd-label">Q${index + 1} ${escapeHtml(translateText(answer.card.title))}</b>
    <ul>${question.counts.map((count, choice) => `<li class="${choice === answer.correct ? 'is-answer' : ''}">
      <i style="background:${COLORS[choice]}"></i><span>${escapeHtml(answer.card.choices[choice])}</span><b>${Math.round((count / question.total) * 100)}%</b>
    </li>`).join('')}</ul>
  </div>`;
}

function answerCrowdWaitView(result) {
  const stats = result.answerStats;
  if (!stats || stats.questions) return '';
  return `<p class="challenge-note" data-testid="challenge-result-crowd-wait">3人以上が答えると、問題ごとのみんなの答えが見られます。</p>`;
}

function resultFeedbackSequenceKey() {
  if (!state.result) return '';
  const answerKey = state.result.answers
    .map((answer) => `${answer.selected}:${answer.correct}`)
    .join(',');
  return `${state.result.code}:${state.result.participant?.name || ''}:${answerKey}`;
}

function stopResultFeedbackSequence() {
  resultFeedbackObserver?.disconnect();
  resultFeedbackObserver = null;
  if (resultFeedbackTimer) window.clearTimeout(resultFeedbackTimer);
  resultFeedbackTimer = 0;
  resultFeedbackQueue = [];
  resultFeedbackBusy = false;
  resultFeedbackKey = '';
}

function revealNextResultFeedback() {
  if (resultFeedbackBusy || !resultFeedbackQueue.length) return;
  resultFeedbackBusy = true;
  const card = resultFeedbackQueue.shift();
  card?.classList.add('is-feedback-revealed');
  resultFeedbackTimer = window.setTimeout(() => {
    resultFeedbackBusy = false;
    resultFeedbackTimer = 0;
    revealNextResultFeedback();
  }, 560);
}

function queueResultFeedbackCard(card) {
  if (!card || card.classList.contains('is-feedback-revealed')
    || resultFeedbackQueue.includes(card)) return;
  resultFeedbackObserver?.unobserve(card);
  resultFeedbackQueue.push(card);
  revealNextResultFeedback();
}

function startResultFeedbackSequence() {
  const key = resultFeedbackSequenceKey();
  if (!key) return;
  const cards = Array.from(app.querySelectorAll('[data-result-answer]'));
  if (!cards.length) return;
  if (key === resultFeedbackKey) {
    cards.forEach((card) => card.classList.add('is-feedback-revealed'));
    return;
  }

  stopResultFeedbackSequence();
  resultFeedbackKey = key;
  cards.forEach((card) => card.classList.add('is-feedback-awaiting'));

  if (typeof IntersectionObserver !== 'function') {
    cards.forEach((card) => queueResultFeedbackCard(card));
    return;
  }

  resultFeedbackObserver = new IntersectionObserver((entries) => {
    entries
      .filter((entry) => entry.isIntersecting)
      .sort((left, right) => Number(left.target.dataset.resultAnswer)
        - Number(right.target.dataset.resultAnswer))
      .forEach((entry) => queueResultFeedbackCard(entry.target));
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.25 });
  cards.forEach((card) => resultFeedbackObserver.observe(card));
}

// Perfect score: gold card + confetti + fanfare, then a share popup a few seconds later.
const PERFECT_POPUP_DELAY_MS = 3500;

let perfectPopupTimer = 0;
let closePerfectPopup = () => {};

// 部屋と何回目の挑戦かの印。もう一度・次の人のときだけ変わり、ボードの更新では変わらない。
function shownResultKey() {
  return state.result ? `${state.result.code}:${dailyResultAttempt}` : '';
}

function celebratePerfectResult() {
  const shown = shownResultKey();
  launchConfetti(document);
  playFanfare(window);
  clearTimeout(perfectPopupTimer);
  perfectPopupTimer = setTimeout(() => {
    if (state.mode !== 'result' || shownResultKey() !== shown) return;
    trackAnalyticsEvent('result_share_action', { game_type: 'challenge', action: 'perfect-popup', outcome: 'shown' });
    closePerfectPopup = showPerfectSharePopup(document, {
      locale: currentLocale,
      dir: document.documentElement.dir || 'ltr',
      onShare: async () => {
        trackShareButtonPress('native');
        const outcome = await shareResult(tagSharePayload(resultSharePayload(), 'native'));
        trackAnalyticsEvent('result_share_action', { game_type: 'challenge', action: 'perfect-popup', outcome });
        if (outcome === 'unavailable') {
          document.querySelector('[data-testid="challenge-result-share"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      },
    });
  }, PERFECT_POPUP_DELAY_MS);
}

function stopPerfectCelebration() {
  clearTimeout(perfectPopupTimer);
  closePerfectPopup();
  closePerfectPopup = () => {};
}
