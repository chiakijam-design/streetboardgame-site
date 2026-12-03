import { resultQrCta, shareHashtag } from './src/i18n/qr-cta-copy.js';
import { loadPersonalQuestions, changePersonalQuestions, autoSavePersonalQuestion, personalQuestionCard, personalQuestionBatch, restorePersonalQuestion, submissionEligibleCards, publicQuizCards } from './src/questions/personal-library.js';
import { personalQuestionCopy } from './src/i18n/personal-question-copy.js';
import { personalHistoryCopy, personalCompactCopy } from './src/i18n/personal-question-history-copy.js';
import { personalBatchCopy } from './src/i18n/personal-question-batch-copy.js';
import { personalAutosaveCopy } from './src/i18n/personal-question-autosave-copy.js';
import { validQuizLength, answeredQuestionCount, completedCreatorQuiz, answerGapBeforeLater } from './src/challenge/length.js';
import { boardCopy } from './src/i18n/challenge-board-copy.js';
import { challengeCopy } from './src/i18n/challenge-copy.js';
import { challengeResultCopy } from './src/i18n/challenge-result-copy.js';
import { challengeCompletionCopy, challengeGapCopy } from './src/i18n/challenge-completion-copy.js';
import { challengeStartCopy } from './src/i18n/challenge-start-copy.js';
import { participantAnswerOwnerText } from './src/i18n/challenge-participant-copy.js';
import { weeklyQuestionPacks } from './src/challenge/packs.js';
import { publicQuestionExamples } from './src/challenge/examples.js';
import { resultShareMarkup, bindResultShare, shareResult, tagSharePayload, tagShareUrl, RESULT_SHARE_PRIMARY } from './src/platform/resultShare.js';
import { isPerfectResult, perfectTitle, launchConfetti, playFanfare, showPerfectSharePopup } from './src/challenge/perfect.js';
import { INVITE_SHARE_LABELS, challengeInvitePayload, createChallengeInviteCanvas } from './src/platform/inviteShare.js';
import { createStoryCanvas } from './src/platform/storyImage.js';
import { mergeChallengeCards, pickChallengeCards } from './src/challenge/data.js';
import { questionPackBySlug, questionPackCards, questionPacks } from './src/challenge/packs.js';
import {
  changedQuestionCandidates,
  loadManagedQuestionCards,
  hiddenQuestionIdSet,
  loadQuestionTrendMetrics,
  recordQuestionSelectionEvent,
  reportManagedQuestion,
  submitQuestionCandidates,
} from './src/questions/catalog.js';
import { buildRecentQuestionGroups } from './src/questions/trends.js';
import { QUESTION_PUBLICATION_NOTICE, QUESTION_REVIEW_CRITERIA } from './src/questions/safety.js';
import {
  copyText,
} from './src/platform/share.js';
import { createQuizFeedbackSoundPlayer } from './src/platform/quizFeedbackSound.js';
import { renderNotebookQuestionCard } from './src/challenge/question-card.js';
import { updateAdHost } from './src/ads/adsense.js';
import { AD_PLACEMENTS } from './src/ads/placement-policy.js';
import { localizedQuestionCard, wrapLocalizedText, editedQuestionValue } from './src/i18n/display-copy.js';
import { buildQuestionConversationInsights } from './src/challenge/insights.js';
import {
  getChallengeResultTier,
  getChallengeResultTierEnglish,
  getChallengeReviewLines,
  getChallengeReviewLinesEnglish,
} from './src/challenge/result.js';
import { isEnglish, localizeDom, languagePrefix, currentLocale, translateText, protectUserCopy, localizedAlert, localizedConfirm } from './src/i18n/runtime.js';
import { stripLocalePrefix } from './src/i18n/locales.js';
import { localizedCanvasContext, collectProtectedUserCopy } from './src/i18n/canvas-copy.js';
import { trackAnalyticsEvent, trackGamePlay } from './src/analytics/events.js';
import { sendChallengeDailyAction } from './src/analytics/client-daily-actions.js';
import { rememberShareArrival, sendShareFunnel } from './src/analytics/client-share-funnel.js';
import { sendChallengeShareAction } from './src/analytics/client-share-actions.js';
import { loadQRCode } from './src/platform/qr-loader.js';

const COLORS = ['#77bb62', '#3f78bd', '#f5c83b', '#d3313b', '#ef8730'];
const COLOR_NAMES = ['緑', '青', '黄', '赤', '橙'];
const QUESTION_COUNT = 10;
const AUTOMATIC_BOARD_POLICY = 'auto-best-v1';
const CHALLENGE_SHARE_VERSION = 'challenge-20260726-1';
const CREATOR_DRAFT_KEY = 'watachan-challenge-creator-draft:v1';
const MANAGE_HISTORY_KEY = 'watachan-challenge-manage-history:v1';
const MANAGE_STATE_KEY = 'wataChallengeManage';
const RESULT_GIRL_IMAGE_SRC = '/assets/character/girl-default.webp';
const RESULT_QR_IMAGE_SRC = '/assets/qr-site.png?v=20260710-qr-1';
const quizFeedbackSoundPlayer = createQuizFeedbackSoundPlayer();
window.addEventListener('pointerdown', () => quizFeedbackSoundPlayer.prime(), { once: true, passive: true });
const app = document.getElementById('challenge-app');
let allCards = isEnglish
  ? mergeChallengeCards(window.ENGLISH_COMMON_QUESTION_CARDS)
  : mergeChallengeCards(window.COMMON_QUESTION_CARDS);
const currentUrl = new URL(location.href);
const pagePath = stripLocalePrefix(currentUrl.pathname).replace(/\/+$/, '') || '/challenge';
const roomCode = currentUrl.searchParams.get('room')?.trim().toUpperCase() || '';
const preferredCardId = currentUrl.searchParams.get('question')?.trim() || '';
const preferredPackSlug = currentUrl.searchParams.get('pack')?.trim() || '';
const quickStart = readCreatorQuickStart('challenge');
// 2026-11-21 (Codex review #6): when a draft already exists, starting from the home page shows the
// start screen (with "resume" and "start a new one") instead of silently replacing the draft.
const quickStartHasDraft = Boolean(quickStart && creatorDraft());
const hashManageToken = new URLSearchParams(location.hash.slice(1)).get('manage') || '';
const entryManageState = history.state?.[MANAGE_STATE_KEY];
const historyManageToken = entryManageState?.code === roomCode && /^[a-f0-9]{48}$/i.test(entryManageState.token || '') ? entryManageState.token : '';
const savedManageToken = roomCode ? manageHistory().find((item) => item.code === roomCode)?.token || '' : '';
const initialManageToken = hashManageToken || historyManageToken || savedManageToken;
document.documentElement.dataset.challengePage = pagePath.split('/').pop() || 'challenge';

if (roomCode && initialManageToken && ['/challenge', '/challenge/manage'].includes(pagePath)) {
  replaceManageUrl(roomCode, initialManageToken);
}

let state = {
  mode: initialMode(),
  finishCount: 0,
  roomCode,
  room: null,
  cards: quickStart && !quickStartHasDraft ? pickChallengeCards(allCards, QUESTION_COUNT).map(toCreatorDraftCard) : [],
  answers: [],
  questionIndex: 0,
  creatorName: quickStart?.name || '',
  participantName: '',
  participantToken: roomCode ? participantToken(roomCode) : '',
  manageToken: initialManageToken,
  participants: [],
  ranking: [],
  library: [],
  questionTrends: { weeklySelections: [], recentApprovals: [], liveResponses: [] },
  questionTrendsLoaded: false,
  result: null,
  resultImageUrl: '',
  resultStoryUrl: '',
  resultImageBusy: false,
  resultImageError: '',
  error: '',
  loading: false,
  answerPending: false,
  questionSubmissionConsent: true,
  questionSubmissionStatus: '',
  questionSubmissionCount: 0,
  questionSubmissionCandidates: [],
  editingQuestion: false,
  editingOriginalCard: null,
};
state.personalView = '';
state.personalEditId = '';
state.personalMessage = '';
state.personalError = '';
let lastQuestionViewportKey = '';
let personalLibrarySnapshot = { items: [] };
let questionCatalogReady = false;
let invitationImage = { key: '', src: '', busy: false, error: false };
function invitationKey() { return state.room ? JSON.stringify([currentLocale, state.room.code, state.room.creatorName]) : ''; }
const trackedCreatorQuestions = new WeakSet();

function trackChallengeShare(method, contentType) {
  trackAnalyticsEvent('share', {
    method,
    content_type: contentType,
    item_id: contentType,
    game_type: 'challenge',
    play_mode: 'async',
  });
}
let resultFeedbackKey = '';
let dailyReportObserver = null;
let dailyResultAttempt = 0;
let resultFeedbackObserver = null;
let resultFeedbackTimer = 0;
let resultFeedbackQueue = [];
let resultFeedbackBusy = false;

function initialMode() {
  if (pagePath === '/challenge/library') return 'library';
  if (pagePath === '/challenge/ranking') return 'ranking';
  if (pagePath === '/challenge/manage') return 'manage';
  if (pagePath === '/challenge' && !roomCode && quickStart && !quickStartHasDraft) return 'creator-edit';
  return roomCode ? (initialManageToken ? 'manage' : 'join') : 'create';
}

function readCreatorQuickStart(expectedMode) {
  try {
    const raw = sessionStorage.getItem('watachan:creator-quick-start:v1');
    if (!raw) return null;
    sessionStorage.removeItem('watachan:creator-quick-start:v1');
    const value = JSON.parse(raw);
    const name = String(value?.name || '').trim().slice(0, 12);
    const age = Date.now() - Number(value?.createdAt || 0);
    if (value?.mode !== expectedMode || !name || age < 0 || age > 10 * 60 * 1000) return null;
    return { name };
  } catch (error) {
    return null;
  }
}

function setState(patch) {
  state = { ...state, ...patch };
  render();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[character]));
}

function render() {
  if (!app) return;
  const viewKey = state.loading ? '' : `${state.mode}:${state.roomCode}`;
  const sameView = viewKey && app.dataset.viewKey === viewKey;
  const openPeople = sameView && state.mode === 'manage'
    ? new Set([...app.querySelectorAll('[data-participant-details][open]')].map((detail) => detail.dataset.participantDetails))
    : null;
  // 2026-11-30：開いた「ほかの方法」は、同じ画面の描き直しでは開いたままにする。
  const shareMoreOpen = Boolean(sameView && app.querySelector('[data-result-share-more]')?.open);
  if (sameView && state.mode === 'result') {
    state.resultShareIncludeScore = app.querySelector('#result-share-include-score')?.checked ?? state.resultShareIncludeScore;
    state.resultDetailsOpen = app.querySelector('.challenge-result-details')?.open ?? state.resultDetailsOpen;
  }
  app.dataset.viewKey = viewKey;
  protectUserCopy([...collectProtectedUserCopy(state, allCards), ...state.cards.filter(card => card.personalQuestion).flatMap(card => [card.title, ...card.choices])]);
  document.documentElement.dataset.challengeMode = state.mode;
  const questionViewportKey = !state.editingQuestion
    && ['creator-edit', 'creator-answer', 'participant-answer'].includes(state.mode)
    ? `${state.mode}:${state.questionIndex}`
    : '';
  const body = state.loading
    ? loadingView()
    : state.mode === 'create' ? createStartView()
      : state.mode === 'creator-edit' ? creatorEditView()
        : state.mode === 'creator-answer' ? questionView(true)
        : state.mode === 'manage' ? manageView()
          : state.mode === 'join' ? joinView()
            : state.mode === 'participant-answer' ? questionView(false)
              : state.mode === 'result' ? resultView()
                : state.mode === 'ranking' ? rankingView()
                  : state.mode === 'library' ? libraryView()
                    : errorView();
  app.innerHTML = body;
  if (shareMoreOpen) app.querySelectorAll('[data-result-share-more]').forEach((detail) => { detail.open = true; });
  if (openPeople) app.querySelectorAll('[data-participant-details]').forEach((detail) => {
    detail.open = openPeople.has(detail.dataset.participantDetails);
  });
  const answerOwner = state.mode === 'participant-answer' ? app.querySelector('[data-testid="participant-answer-owner"]') : null;
  if (answerOwner) answerOwner.textContent = participantAnswerOwnerText(currentLocale, state.room?.creatorName);
  if (state.mode === 'creator-edit' && (state.personalView || state.editingQuestion || state.cards[state.questionIndex]?.personalQuestion)) {
    app.setAttribute('data-clarity-mask', 'true');
  } else app.removeAttribute('data-clarity-mask');
  app.classList.remove('is-booting');
  app.removeAttribute('aria-busy');
  localizeDom(app);
  bindEvents();
  if (state.mode === 'manage') paintRecentChallengeSave();
  scheduleDailyReportView();
  trackCurrentCreatorQuestionShown();
  if (state.mode === 'manage' && state.room && invitationImage.key !== invitationKey()) prepareInvitationImage();
  if (state.mode === 'result' && state.result && !state.resultImageUrl
    && !state.resultImageBusy && !state.resultImageError) {
    prepareResultImage();
  }
  if (state.mode === 'result' && state.result && celebratedResult !== state.result && isPerfectResult(state.result)) {
    celebratedResult = state.result;
    celebratePerfectResult();
  }
  if (state.mode === 'result' && state.result && (state.resultImageUrl || state.resultImageError)) {
    requestAnimationFrame(startResultFeedbackSequence);
  } else if (state.mode !== 'result') {
    stopPerfectCelebration();
    stopResultFeedbackSequence();
  }
  if (questionViewportKey && questionViewportKey !== lastQuestionViewportKey) {
    // 2026-11-27（Codex 見直し 11/26 ①-5）：同じ画面のまま次（前）の問題へ進んだときは、押したボタンが消えるので、
    // 新しい問題の見出しへフォーカスを移す（キーボード・読み上げで続きが分かるように）。画面に入った最初はそのまま。
    const movedQuestion = lastQuestionViewportKey.split(':')[0] === state.mode;
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      const heading = movedQuestion ? app.querySelector('.notebook-card-accessible-title') : null;
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    });
  }
  lastQuestionViewportKey = questionViewportKey;
  updateAdHost(app, currentAdCandidate(), translateText('広告'));
}

// The four approved ad scenes (docs/ADVERTISING_PLACEMENT_POLICY.md). The ad
// sits after the whole game root: after the result, share controls and board.
const LIBRARY_LONG_BROWSE_MS = 30_000;
let libraryBrowseStartedAt = 0;
let libraryLongBrowseCompleted = false;
let libraryBrowseTimer = 0;
let libraryScrollListener = null;
function trackLibraryBrowse() {
  if (state.mode !== 'library' || state.loading) {
    libraryBrowseStartedAt = 0;
    clearTimeout(libraryBrowseTimer);
    if (libraryScrollListener) window.removeEventListener('scroll', libraryScrollListener);
    libraryScrollListener = null;
    return;
  }
  if (libraryBrowseStartedAt || libraryLongBrowseCompleted) return;
  libraryBrowseStartedAt = Date.now();
  const check = () => {
    const scrolled = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight * 0.6;
    if (libraryLongBrowseCompleted || !scrolled || Date.now() - libraryBrowseStartedAt < LIBRARY_LONG_BROWSE_MS) return;
    libraryLongBrowseCompleted = true;
    window.removeEventListener('scroll', libraryScrollListener);
    libraryScrollListener = null;
    if (state.mode === 'library') updateAdHost(app, currentAdCandidate(), translateText('広告'));
  };
  libraryScrollListener = check;
  window.addEventListener('scroll', libraryScrollListener, { passive: true });
  libraryBrowseTimer = setTimeout(check, LIBRARY_LONG_BROWSE_MS);
}

function currentAdCandidate() {
  trackLibraryBrowse();
  if (state.loading || state.editingQuestion) return null;
  const blocking = {
    isCreatingQuestions: ['creator-edit', 'creator-answer'].includes(state.mode),
    isAnsweringQuestions: state.mode === 'participant-answer',
  };
  if (state.mode === 'result' && state.result) {
    const answered = state.result.answers?.length || 0;
    return { placement: AD_PLACEMENTS.RESULT_AFTER_DISPLAY, context: { ...blocking,
      resultDisplayed: Boolean(state.resultImageUrl || state.resultImageError),
      answeredQuestionCount: answered, totalQuestionCount: answered } };
  }
  if (state.mode === 'ranking' && state.room && state.ranking) {
    return { placement: AD_PLACEMENTS.AFTER_UNDERSTANDING_BOARD, context: { ...blocking, understandingBoardViewed: true } };
  }
  if (state.mode === 'library') {
    return { placement: AD_PLACEMENTS.LIBRARY_AFTER_LONG_BROWSE, context: { ...blocking, libraryLongBrowseCompleted } };
  }
  if (state.mode === 'create') {
    return { placement: AD_PLACEMENTS.BEFORE_NEW_DIAGNOSIS, context: { ...blocking, beforeDiagnosisStart: true } };
  }
  return null;
}

function trackDailyResultAction(metric) {
  sendChallengeDailyAction(state.result?.code, state.participantToken, dailyResultAttempt, metric);
}

function trackShareButtonPress(action) {
  if (state.mode === 'manage') {
    sendChallengeShareAction({ code: state.room?.code, surface: 'invite', action, manageToken: state.manageToken });
  } else if (state.mode === 'result') {
    sendChallengeShareAction({ code: state.result?.code, surface: 'result', action,
      participantToken: state.participantToken, attempt: dailyResultAttempt });
  }
}

function scheduleDailyReportView() {
  dailyReportObserver?.disconnect();
  const report = app.querySelector('[data-testid="challenge-ai-review"]');
  if (!report || !state.result) return;
  if (!('IntersectionObserver' in window)) return;
  dailyReportObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.25)) return;
    dailyReportObserver.disconnect();
    trackDailyResultAction('answer_report_viewed');
  }, { threshold: 0.25 });
  dailyReportObserver.observe(report);
}

function trackCurrentCreatorQuestionShown() {
  if (!questionCatalogReady || state.mode !== 'creator-edit' || state.editingQuestion) return;
  const card = state.cards[state.questionIndex];
  if (!card || trackedCreatorQuestions.has(card)) return;
  const questionId = String(card.sourceId || '');
  if (!questionId) return;
  trackedCreatorQuestions.add(card);
  recordQuestionSelectionEvent(questionId, 'challenge', 'shown');
}

function finishEarlyControls() {
  const count = answeredQuestionCount(state.cards, state.answers);
  const copy = challengeCompletionCopy(currentLocale, count, state.cards.length);
  // 2026-11-22（Gemini 見直し6）：途中に未回答があり、その後ろに答えた問題があるときは、完成で後ろを消さない（その番号の答えを選んでもらう）
  const gap = answerGapBeforeLater(state.cards, state.answers);
  const help = gap >= 0 ? challengeGapCopy(currentLocale, gap + 1) : copy.help;
  return `<button class="challenge-secondary" data-action="finish-early" aria-describedby="challenge-finish-help" ${!count || gap >= 0 || state.loading ? 'disabled' : ''}>${escapeHtml(copy.label)}</button>
    <p class="challenge-note" id="challenge-finish-help" data-testid="challenge-finish-help">${escapeHtml(help)}</p>`;
}

function finishConfirmationView() {
  const count = answeredQuestionCount(state.cards, state.answers);
  const copy = challengeCompletionCopy(currentLocale, count, state.cards.length);
  return shell('QUIZ MAKER', copy.label, '',
    `<section class="challenge-panel" data-testid="finish-quiz-confirmation">
      <p>${escapeHtml(copy.help)}</p>
      <button class="challenge-primary" data-action="confirm-finish" ${!count || state.loading ? 'disabled' : ''}>${escapeHtml(copy.label)}</button>
      <button class="challenge-secondary" data-action="cancel-finish">${escapeHtml(translateText('キャンセル'))}</button>
    </section>`);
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

function creatorEditView() {
  if (state.personalView) return personalLibraryView();
  if (state.finishCount) return finishConfirmationView();
  const card = state.cards[state.questionIndex];
  if (!card) return errorView();
  if (state.editingQuestion) return creatorQuestionEditView(card);
  const selected = state.answers[state.questionIndex];
  return shell(
    'QUIZ MAKER',
    `${state.creatorName}さんのクイズを作成`,
    '自分の答えを1つ選ぶと、その問題がクイズに追加されて次へ進みます。',
    `<section class="challenge-question-wrap challenge-builder" data-testid="challenge-question-editor">
      <div class="challenge-progress" aria-label="${state.questionIndex + 1}問目、全${state.cards.length}問">
        ${progressDots('builder')}
      </div>
      <article class="challenge-card challenge-builder-card notebook-question-card" data-testid="challenge-builder-paper-card">
        <div class="challenge-q-number notebook-card-counter">Q${state.questionIndex + 1}/${state.cards.length}</div>
        <h2 class="notebook-card-accessible-title">${escapeHtml(translateText(card.title))}</h2>
        ${renderNotebookQuestionCard(localizedQuestionCard(card, translateText), { answerAction: 'builder-answer', locale: currentLocale })}
      </article>
      <div class="challenge-answer-pad challenge-builder-answer-pad" data-testid="challenge-builder-answer-pad">
        <div class="challenge-answer-pad-heading">
          <span>自分の正解</span>
          <small>タップでドットの色を選択</small>
        </div>
        <div class="challenge-color-choices">
          ${card.choices.map((choice, index) => `
            <button
              type="button"
              data-action="builder-answer"
              data-choice="${index}"
              class="challenge-color-choice ${selected === index ? 'is-selected' : ''}"
              aria-label="${escapeHtml(choice)}を正解に選ぶ"
            >
              <i style="background:${COLORS[index]}" aria-hidden="true"></i>
              <span>${COLOR_NAMES[index]}</span>
            </button>
          `).join('')}
        </div>
        <p>ドットの色は、お題カード左側の5色と対応しています</p>
      </div>
      <p class="challenge-builder-help">色ボタンを押すと、この1問が完成します。</p>
      <div class="challenge-builder-actions">
        <button class="challenge-secondary" data-action="skip-question">この問題をスキップ</button>
        <button class="challenge-secondary" data-action="edit-question">✎ 問題・選択肢を編集する</button>
      </div>
      ${finishEarlyControls()}
      <div class="challenge-builder-actions">
        <button class="challenge-secondary" data-action="custom-question">＋ 自分で問題を作る</button>
        <button class="challenge-secondary" data-action="personal-library">${escapeHtml(personalQuestionCopy(currentLocale, 'pick'))}</button>
      </div>
      ${questionReportControls(card)}
      ${card.personalSaveError ? personalStatusView() : ''}
      ${personalConsentView(card)}
      <label class="challenge-consent" ${card.personalQuestion ? 'hidden' : ''}>
        <input id="question-submit-consent" type="checkbox" ${state.questionSubmissionConsent ? 'checked' : ''}
          aria-label="このクイズを友達や他の人も使えるようにする">
        <span><b>このクイズを友達や他の人も使えるようにする</b><br>
        <small>初期状態はONです。ONのままなら、自作・編集した問題を掲載候補として運営へ送ります。外してもクイズは作れます。<br>${QUESTION_PUBLICATION_NOTICE}<br>${QUESTION_REVIEW_CRITERIA}</small></span>
      </label>
      <div class="challenge-builder-footer">
        ${state.questionIndex > 0 ? '<button class="challenge-secondary" data-action="previous-builder-question">← 前の問題へ戻る</button>' : ''}
        <button class="challenge-secondary" data-action="back-create">名前入力に戻る</button>
      </div>
    </section>`,
  );
}

function creatorQuestionEditView(card) {
  const index = state.questionIndex;
  return shell(
    'EDIT QUESTION',
    `Q${index + 1}を編集する`,
    '問題文と5つの選択肢を編集してから、答えを選んでください。',
    `<section class="challenge-panel challenge-single-editor" data-testid="challenge-question-edit-form">
      <label class="challenge-label" for="builder-question">問題文</label>
      <textarea id="builder-question" data-question="${index}" maxlength="80"
        aria-label="Q${index + 1}の問題文">${escapeHtml(translateText(card.title))}</textarea>
      ${card.choices.map((choice, choiceIndex) => `<label class="challenge-option-edit">
        <b>${choiceIndex + 1}</b>
        <input data-option="${index}:${choiceIndex}" maxlength="40" value="${escapeHtml(translateText(choice))}"
          aria-label="Q${index + 1} 選択肢${choiceIndex + 1}">
      </label>`).join('')}
      <label class="challenge-consent" ${card.personalQuestion ? 'hidden' : ''}>
        <input id="question-submit-consent" type="checkbox" ${state.questionSubmissionConsent ? 'checked' : ''}
          aria-label="このクイズを友達や他の人も使えるようにする">
        <span><b>このクイズを友達や他の人も使えるようにする</b><br>
        <small>初期状態はONです。ONのままなら、自作・編集した問題を掲載候補として運営へ送ります。外してもクイズは作れます。<br>${QUESTION_PUBLICATION_NOTICE}<br>${QUESTION_REVIEW_CRITERIA}</small></span>
      </label>
      ${personalConsentView(card)}
      <button class="challenge-primary" data-action="save-question-edit">この内容で問題に戻る <span>▶</span></button>
      <button class="challenge-secondary" data-action="personal-library">${escapeHtml(personalQuestionCopy(currentLocale, 'pick'))}</button>
      ${personalStatusView()}
      <p class="challenge-note" data-testid="personal-autosave-notice">${escapeHtml(personalAutosaveCopy(currentLocale, 'notice'))}</p>
      <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'privacy'))}</p>
      <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'server'))}</p>
      <button class="challenge-secondary" data-action="cancel-question-edit">キャンセル</button>
    </section>`,
  );
}

const personalStorage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};

function personalStatusView() {
  const failure = state.personalError || (!state.personalView && state.cards[state.questionIndex]?.personalSaveError);
  const key = failure || state.personalMessage;
  return key ? `<p class="challenge-note" role="${failure ? 'alert' : 'status'}">${escapeHtml(personalQuestionCopy(currentLocale, key))}</p>` : '';
}

function personalConsentView(card) {
  if (!card.personalQuestion) return '';
  return `<div class="challenge-personal-consent">
    <label class="challenge-consent"><input id="personal-submit-consent" type="checkbox" ${card.personalSubmissionConsent === true ? 'checked' : ''}><span>${escapeHtml(personalQuestionCopy(currentLocale, 'submit'))}</span></label>
    <p class="challenge-note" data-personal-publication-notice>${QUESTION_PUBLICATION_NOTICE}<br>${QUESTION_REVIEW_CRITERIA}</p>
    <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'server'))}</p>
  </div>`;
}

function personalLibraryView() {
  const copy = key => escapeHtml(personalQuestionCopy(currentLocale, key));
  const loaded = loadPersonalQuestions(personalStorage);
  loaded.items.reverse();
  personalLibrarySnapshot = loaded;
  const item = state.personalEditor;
  const editor = state.personalView === 'edit' && item;
  const historyItem = loaded.items.find(question => question.id === state.personalHistoryId);
  const history = state.personalView === 'history';
  return shell('MY QUESTIONS', personalQuestionCopy(currentLocale, 'title'), '',
    `<section class="challenge-panel challenge-personal-library" data-testid="personal-library" data-clarity-mask="true" tabindex="-1" aria-label="${copy('title')}">
      <h2>${copy('title')}</h2>
      <p class="challenge-note">${copy('privacy')}</p><p class="challenge-note">${copy('server')}</p>
      ${!loaded.ok ? `<p role="alert">${copy('failure')}</p>` : ''}
      ${loaded.ok ? personalStatusView() : ''}
      ${history ? `<h2>${escapeHtml(personalHistoryCopy(currentLocale, 'title'))}</h2>
        <ul class="challenge-personal-list" data-testid="personal-history">${(historyItem?.history || []).map((version,index) => `<li><h3 data-user-copy>${escapeHtml(version.title)}</h3><ol data-user-copy>${version.choices.map(choice => `<li>${escapeHtml(choice)}</li>`).join('')}</ol><div class="challenge-personal-actions">
          <button class="challenge-secondary" data-personal-restore-all="${index}">${escapeHtml(personalHistoryCopy(currentLocale,'all'))}</button>
          <button class="challenge-secondary" data-personal-restore-choices="${index}">${escapeHtml(personalHistoryCopy(currentLocale,'choices'))}</button></div></li>`).join('')}</ul>
        ${!historyItem?.history.length ? `<p>${escapeHtml(personalHistoryCopy(currentLocale,'empty'))}</p>` : ''}
        <button class="challenge-secondary" data-action="personal-list">${copy('back')}</button>` : editor ? `<div class="challenge-single-editor" data-testid="personal-template-editor">
        <label class="challenge-label" for="personal-question">${escapeHtml(translateText('問題文'))}</label>
        <textarea id="personal-question" maxlength="80" data-user-copy>${escapeHtml(item.title)}</textarea>
        ${item.choices.map((choice, index) => `<label class="challenge-option-edit"><b>${index + 1}</b><input data-personal-option="${index}" maxlength="40" value="${escapeHtml(choice)}" aria-label="${index + 1}" data-user-copy></label>`).join('')}
        <p class="challenge-note">${copy('invalid')}</p>
        <button class="challenge-primary" data-action="personal-update">${escapeHtml(personalAutosaveCopy(currentLocale, 'done'))}</button>
        <button class="challenge-secondary" data-action="personal-list">${copy('back')}</button>
      </div>` : `<p class="challenge-note">${loaded.items.length}/30</p>
        <ul class="challenge-personal-list">${loaded.items.map((question, index) => `<li>
          <h2 data-user-copy><label class="challenge-personal-select"><input type="checkbox" data-personal-select="${index}" ${(state.personalSelection || []).includes(question.id) ? 'checked' : ''}><span>${escapeHtml(question.title)}</span></label></h2>
          <details data-personal-options><summary>${escapeHtml(personalCompactCopy(currentLocale,'choices'))}</summary><ol data-user-copy>${question.choices.map(choice => `<li>${escapeHtml(choice)}</li>`).join('')}</ol></details>
          <div class="challenge-personal-actions">
            <button class="challenge-primary" data-personal-use="${index}">${copy('use')}</button>
            <button class="challenge-secondary" data-personal-edit="${index}">${copy('edit')}</button>
            <button class="challenge-secondary" data-personal-history="${index}">${escapeHtml(personalCompactCopy(currentLocale,'history'))}</button>
            <button class="challenge-secondary" data-personal-delete="${index}">${copy('remove')}</button>
          </div>
        </li>`).join('')}</ul>${loaded.ok && !loaded.items.length ? `<p>${copy('empty')}</p>` : ''}
        <div class="challenge-personal-batch"><p class="challenge-note">${escapeHtml(personalBatchCopy(currentLocale,'help',{max:state.cards.length-state.questionIndex}))}</p>
        <button class="challenge-primary" data-action="personal-use-batch" ${(state.personalSelection || []).length ? '' : 'disabled'}>${escapeHtml(personalBatchCopy(currentLocale,'apply',{count:(state.personalSelection || []).length}))}</button></div>
        <button class="challenge-secondary" data-action="personal-close">${copy('back')}</button>`}
    </section>`);
}

function personalPatch(patch, focus = '[data-testid="personal-library"]') {
  setState(patch);
  requestAnimationFrame(() => {
    const target = app.querySelector(focus);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: focus === '[data-testid="personal-library"]' ? 'start' : 'nearest' });
  });
}

function personalWrite(operation) {
  const result = changePersonalQuestions(personalStorage, { ...operation, allowEviction: operation.type !== 'delete' });
  state.personalError = result.ok ? '' : ['invalid','limit'].includes(result.error) ? result.error : 'failure';
  state.personalMessage = result.ok ? 'saved' : '';
  return result;
}

function bindPersonalLibrary() {
  app.querySelector('[data-action="personal-library"]')?.addEventListener('click', () => {
    if (state.personalView) return;
    let failure = '';
    if (state.editingQuestion && autoSaveCreatorEdit()) failure = state.cards[state.questionIndex]?.personalSaveError || '';
    captureCreatorConsent();
    personalPatch({ personalView: 'list', personalSelection: [], personalError: failure, personalMessage: '' });
  });
  app.querySelector('[data-action="personal-close"]')?.addEventListener('click', () => personalPatch({ personalView: '', personalError: '', personalMessage: '' }, '[data-action="personal-library"]'));
  app.querySelector('[data-action="personal-list"]')?.addEventListener('click', () => personalPatch({ personalView: 'list', personalError: '', personalMessage: '' }));
  const loaded = state.personalView ? personalLibrarySnapshot : { items: [] };
  const remaining = state.cards.length - state.questionIndex;
  function updatePersonalSelection() {
    const selected = new Set(state.personalSelection || []);
    app.querySelectorAll('[data-personal-select]').forEach(input => { input.disabled = !input.checked && selected.size >= remaining; });
    const button = app.querySelector('[data-action="personal-use-batch"]');
    if (button) { button.disabled = selected.size === 0; button.textContent = personalBatchCopy(currentLocale,'apply',{count:selected.size}); }
  }
  app.querySelectorAll('[data-personal-select]').forEach(input => input.addEventListener('change', () => {
    const item = loaded.items[Number(input.dataset.personalSelect)]; if (!item) return;
    const selected = new Set(state.personalSelection || []);
    if (input.checked && selected.size < remaining) selected.add(item.id); else selected.delete(item.id);
    input.checked = selected.has(item.id); state.personalSelection = [...selected]; updatePersonalSelection();
  }));
  updatePersonalSelection();
  app.querySelector('[data-action="personal-use-batch"]')?.addEventListener('click', () => {
    if (state.personalView !== 'list') return;
    const selection = loaded.items.filter(item => (state.personalSelection || []).includes(item.id));
    if (!selection.length || selection.length > remaining) return;
    const batch = personalQuestionBatch(state.cards,state.answers,state.questionIndex,selection,`USR${Date.now()}`);
    const next = { ...batch, personalView:'', personalSelection:[], editingQuestion:false, editingOriginalCard:null, personalMessage:'', personalError:'', error:'' };
    saveCreatorDraft({...state,...next}); personalPatch(next,'[data-action="builder-answer"]');
  });
  for (const [attribute, action] of [['use', 'use'], ['edit','edit'], ['delete','delete'], ['history','history']]) {
    app.querySelectorAll(`[data-personal-${attribute}]`).forEach(button => button.addEventListener('click', () => {
      const item = loaded.items[Number(button.getAttribute(`data-personal-${attribute}`))];
      if (!item) return;
      if (action === 'edit') return personalPatch({ personalView: 'edit', personalEditId: item.id, personalEditor: structuredClone(item), personalMessage: '', personalError: '' }, '#personal-question');
      if (action === 'history') return personalPatch({ personalView: 'history', personalHistoryId: item.id, personalMessage: '', personalError: '' });
      if (action === 'delete') {
        if (!window.confirm(personalQuestionCopy(currentLocale, 'confirm'))) return;
        const result = personalWrite({ type: 'delete', id: item.id });
        // Do not describe a deletion as a save.
        personalPatch({ personalMessage: '', personalError: result.ok ? '' : 'failure', personalSelection:(state.personalSelection || []).filter(id => id !== item.id) });
        return;
      }
      const cards = state.cards.slice(), answers = state.answers.slice();
      cards[state.questionIndex] = personalQuestionCard(item, `USR${Date.now()}${state.questionIndex}`);
      delete answers[state.questionIndex];
      const next = { cards, answers, personalView: '', personalMessage: '', personalError: '', editingQuestion: false, error: '' };
      saveCreatorDraft({ ...state, ...next });
      personalPatch(next, '[data-action="builder-answer"]');
    }));
  }
  for (const scope of ['all','choices']) app.querySelectorAll(`[data-personal-restore-${scope}]`).forEach(button => button.addEventListener('click', () => {
    const item = loaded.items.find(item => item.id === state.personalHistoryId);
    const version = item?.history[Number(button.getAttribute(`data-personal-restore-${scope}`))];
    if (!version) return;
    const cards = state.cards.slice(), answers = state.answers.slice();
    try {
      cards[state.questionIndex] = restorePersonalQuestion({ ...cards[state.questionIndex], title: translateText(cards[state.questionIndex].title) }, { ...version, id:item.id }, scope, `USR${Date.now()}${state.questionIndex}`);
    } catch { return personalPatch({personalError:'invalid'}); }
    delete answers[state.questionIndex];
    const next = { cards, answers, personalView:'', editingQuestion:false, editingOriginalCard:null, personalMessage:'', personalError:'', error:'' };
    saveCreatorDraft({...state,...next}); personalPatch(next,'[data-action="builder-answer"]');
  }));
  app.querySelector('[data-action="personal-update"]')?.addEventListener('click', () => {
    if (state.personalView !== 'edit') return;
    state.personalEditor = { title: app.querySelector('#personal-question').value, choices: Array.from(app.querySelectorAll('[data-personal-option]'), input => input.value) };
    const result = personalWrite({ type: 'save', id: state.personalEditId, question: state.personalEditor });
    personalPatch({ personalView: result.ok ? 'list' : 'edit' }, result.ok ? '[data-testid="personal-library"]' : '#personal-question');
  });
  app.querySelector('#personal-submit-consent')?.addEventListener('change', () => {
    captureCreatorConsent(); saveCreatorDraft(state);
  });
}

function questionReportControls(card) {
  if (!card?.reportable || !card.managedQuestionId) return '';
  return `<div class="challenge-question-report" data-report-box>
    <label for="challenge-report-reason">不適切なお題を通報</label>
    <select id="challenge-report-reason" data-report-reason>
      <option value="personal-information">個人情報</option>
      <option value="sexual-content">性的内容</option>
      <option value="bullying">いじめ</option>
      <option value="appearance-attack">容姿攻撃</option>
      <option value="discrimination">差別表現</option>
      <option value="other">その他</option>
    </select>
    <button class="challenge-secondary" data-action="report-question" data-question-id="${escapeHtml(card.managedQuestionId)}">このお題を通報する</button>
    <small>通報すると、このお題は確認が終わるまで公開ライブラリから非公開になります。</small>
  </div>`;
}

function loadingView() {
  return '<section class="challenge-panel challenge-centered" aria-live="polite"><div class="challenge-loader"></div><p>読み込み中です…</p></section>';
}

// A missing name is also shown right under the name field, which receives
// focus, so the message is not missed on small screens (2026-11-15).
function nameErrorAttributes(id) {
  return state.error === 'name-required' ? ` aria-invalid="true" aria-describedby="${id}-error"` : '';
}

function nameFieldError(id) {
  return state.error === 'name-required'
    ? `<p class="challenge-field-error" id="${id}-error">${escapeHtml(errorMessage(state.error))}</p>`
    : '';
}

function showNameRequired(id, patch = {}) {
  setState({ ...patch, error: 'name-required' });
  const field = document.getElementById(id);
  if (field) {
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function shell(label, title, description, content) {
  return `
    <section class="challenge-hero">
      <span class="challenge-pill">${escapeHtml(label)}</span>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
    </section>
    ${state.error ? `<p class="challenge-error" role="alert">${escapeHtml(errorMessage(state.error))}</p>` : ''}
    ${content}
  `;
}

function createStartView() {
  const draft = creatorDraft();
  const preferredCard = allCards.find((card) => card.id === preferredCardId);
  const preferredPack = questionPackBySlug(preferredPackSlug, isEnglish);
  const preferredPackQuestions = questionPackCards(allCards, preferredPackSlug, isEnglish, QUESTION_COUNT);
  const historyItems = manageHistory().slice(0, 5); // 2026-12-03 (Astra #1-5): the list shows the newest 5; older tokens stay usable until they expire
  const startCopy = challengeStartCopy(currentLocale, translateText);
  // 2026-12-03 (Astra prev #2-5): the first heading says what this page does (make a quiz); the catchphrase stays in the top bar.
  return shell(
    'わたし理解度診断',
    'みんなに挑戦してもらうクイズを作る',
    startCopy.intro,
    `<nav class="challenge-feature-nav" aria-label="挑戦モードのメニュー">
      <a href="/challenge/library">お題ライブラリ</a>
      ${historyItems.length === 1 ? `<a href="${manageUrl(historyItems[0].code)}">主催者用回答管理</a>` : ''}
    </nav>
    ${boardLaterListView()}
    ${historyItems.length > 1 ? `<details class="challenge-panel challenge-manage-history" data-testid="manage-history"><summary>主催者用回答管理</summary><ul>${historyItems.map((item) => `<li><a href="${manageUrl(item.code)}"><span data-user-copy>${escapeHtml(item.creatorName || '')}</span> <small>${escapeHtml(new Date(Number(item.updatedAt) || Date.now()).toLocaleString(document.documentElement.lang || 'ja', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</small></a></li>`).join('')}</ul></details>` : ''}
    ${draft ? `<section class="challenge-panel challenge-resume" data-testid="creator-resume">
      <span class="challenge-section-label">途中保存あり</span>
      <h2>${escapeHtml(draft.creatorName)}さんのクイズ</h2>
      <p>Q${Math.min(Number(draft.questionIndex) + 1, draft.cards.length)}/${draft.cards.length}から再開できます。この端末だけに保存されています。</p>
      <div class="challenge-button-row">
        <button class="challenge-primary" data-action="resume-create">途中から再開</button>
        <button class="challenge-secondary" data-action="delete-draft">削除</button>
      </div>
    </section>` : ''}
    <section class="challenge-panel">
      <h2>あなたのクイズを作る</h2>
      <ol class="challenge-steps">
        <li>${escapeHtml(startCopy.step)}</li>
        <li>専用URL・QRコードを共有</li>
        <li>${escapeHtml(boardCopy(currentLocale, 'notice'))}</li>
      </ol>
      ${preferredCard ? `<div class="challenge-selected-question">
        <b>選んだお題を必ず入れます</b>
        <span>${escapeHtml(preferredCard.title)}</span>
      </div>` : ''}
      ${preferredPack ? `<div class="challenge-selected-question" data-testid="selected-question-pack">
        <b>選んだ10問パック</b>
        <span>${escapeHtml(preferredPack.title)}</span>
        <small>${preferredPackQuestions.length === QUESTION_COUNT
          ? 'このパックの10問を順番に使います。問題・選択肢はあとから編集できます。'
          : '現在使える問題が10問に満たないため、このパックは利用できません。'}</small>
      </div>` : ''}
      <label class="challenge-label" for="creator-name">出題者の名前（12文字まで）</label>
      <input id="creator-name" class="challenge-input" maxlength="12" autocomplete="nickname"
        placeholder="例：ちあき" value="${escapeHtml(state.creatorName)}"${nameErrorAttributes('creator-name')}>
      ${nameFieldError('creator-name')}
      <button class="challenge-primary" data-action="start-create">${escapeHtml(translateText('クイズを作る'))} <span>▶</span></button>
      <p class="challenge-note">共通のお題ライブラリから出題します。回答途中はこの端末へ自動保存されます。</p><p class="challenge-note">${escapeHtml(challengeCompletionCopy(currentLocale, 0).help)}</p>
    </section>`,
  );
}

function questionView(isCreator) {
  const card = state.cards[state.questionIndex];
  const actor = isCreator ? state.creatorName : state.participantName;
  const selected = state.answers[state.questionIndex];
  return shell(
    isCreator ? 'QUIZ MAKER' : 'CHALLENGE',
    isCreator ? `${actor}さんの答えを登録` : `${state.room.creatorName}さんの答えを予想`,
    isCreator
      ? numberedCopy('選んだ答えは、挑戦者が10問すべて回答するまで公開されません。', state.cards.length)
      : '出題者が選んだ答えを予想してください。',
    `<section class="challenge-question-wrap challenge-answer-screen ${isCreator ? 'is-creator' : 'is-participant'}" data-testid="${isCreator ? 'creator-question' : 'participant-question'}">
      <div class="challenge-progress" aria-label="${state.questionIndex + 1}問目、全${state.cards.length}問">
        ${progressDots(isCreator ? 'creator' : '')}
      </div>
      ${isCreator ? '' : '<p class="challenge-answer-owner" data-testid="participant-answer-owner" data-user-copy></p>'}
      <article class="challenge-card notebook-question-card" data-testid="challenge-paper-card">
        <div class="challenge-q-number notebook-card-counter">Q${state.questionIndex + 1}/${state.cards.length}</div>
        <h2 class="notebook-card-accessible-title">${escapeHtml(translateText(card.title))}</h2>
        ${renderNotebookQuestionCard(localizedQuestionCard(card, translateText), { answerAction: 'answer', disabled: !isCreator && state.answerPending, locale: currentLocale })}
      </article>
      <div class="challenge-answer-pad" data-testid="challenge-answer-pad">
        <div class="challenge-answer-pad-heading">
          <span>${isCreator ? '本人の番' : '予想する番'}</span>
          <small>タップでドットの色を選択</small>
        </div>
        <div class="challenge-color-choices">
          ${card.choices.map((choice, index) => `
            <button
              type="button"
              data-action="answer"
              data-choice="${index}"
              class="challenge-color-choice ${selected === index ? 'is-selected' : ''}"
              ${!isCreator && state.answerPending ? 'disabled aria-busy="true"' : ''}
              aria-label="${escapeHtml(choice)}を選ぶ"
            >
              <i style="background:${COLORS[index]}" aria-hidden="true"></i>
              <span>${COLOR_NAMES[index]}</span>
            </button>
          `).join('')}
        </div>
        <p>ドットの色は、お題カード左側の5色と対応しています</p>
      </div>
      ${isCreator && state.questionIndex > 0 ? '<button class="challenge-secondary" data-action="previous-question">前の問題へ戻る</button>' : ''}
      <p class="challenge-note challenge-centered">ここまでの回答はこの端末へ自動保存されています。</p>
    </section>`,
  );
}

function manageView() {
  const room = state.room;
  if (!room) return errorView();
  const hasCompletedResponses = state.participants.some((participant) => participant?.submitted);
  const conversationInsights = hostConversationInsightsView(state.participants, room.cards);
  const shareLead = isEnglish
    ? `Send ${room.creatorName}'s quiz to friends.`
    : `${room.creatorName}さんの診断を友達へ送りましょう。`;
  return shell(
    'SHARE YOUR QUIZ',
    challengeCopy(currentLocale, 'send'),
    shareLead,
    `<section class="challenge-panel challenge-share-screen" data-testid="challenge-share-screen">
      ${state.cards.some(card => card.personalSaveError) ? `<p class="challenge-note" role="alert">${escapeHtml(personalQuestionCopy(currentLocale, 'failure'))}</p>` : ''}
      <div class="challenge-created-heading">
        <h2>理解度診断ができました</h2>
      </div>
      <p class="challenge-share-lead">${escapeHtml(shareLead)}</p>
      ${!room.participantCount ? `<p data-testid="first-friend-prompt">${escapeHtml(challengeCopy(currentLocale, 'first'))}</p>` : ''}
      ${resultShareMarkup({ locale: currentLocale, translate: translateText, escape: escapeHtml,
        ready: invitationImage.key === invitationKey() && Boolean(invitationImage.src),
        nativeLabel: INVITE_SHARE_LABELS[currentLocale][0], nativeHint: INVITE_SHARE_LABELS[currentLocale][2], showNativeHint: true,
        saveLabel: INVITE_SHARE_LABELS[currentLocale][1], saveAction: 'save-invitation-image', primary: RESULT_SHARE_PRIMARY.invite })}
      ${invitationImage.key === invitationKey() && invitationImage.error ? `<p role="status">${escapeHtml(translateText('画像を保存できませんでした。もう一度お試しください。'))}</p>` : ''}
      <div class="challenge-share-actions" aria-label="完成した理解度診断を共有・保存">
        <a class="challenge-share-action board" href="/challenge/ranking?room=${room.code}" aria-label="理解度ボードを見る">
          <span class="challenge-share-action-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M8 6h16a3 3 0 0 1 3 3v16H8a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"/><path d="M10 11h12m-12 5h12m-12 5h7"/></svg>
          </span>
          <span class="challenge-share-action-copy"><strong>理解度ボードを見る</strong><small>回答状況と結果を確認</small></span>
          <span class="challenge-share-action-arrow" aria-hidden="true">›</span>
        </a>
        <button type="button" class="challenge-share-action recent" data-action="save-recent-challenge"
          aria-label="最近作った診断へ保存">
          <span class="challenge-share-action-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M8 5.5h16a2 2 0 0 1 2 2v19l-10-5-10 5v-19a2 2 0 0 1 2-2Z"/><path d="M11 11h10"/></svg>
          </span>
          <span class="challenge-share-action-copy"><strong>最近作った診断へ保存</strong><small>この端末から開き直せる</small></span>
          <span class="challenge-share-action-arrow" aria-hidden="true">›</span>
        </button>
        <p class="challenge-recent-save-message" data-testid="recent-challenge-save-message"
          role="status" aria-live="polite"></p>
      </div>
      ${understandingBoard(state.ranking, room.cards.length)}
      ${hasCompletedResponses ? conversationInsights : ''}
      <div class="challenge-manage-divider"><span>回答管理</span></div>
      <div class="challenge-count" data-testid="participant-count">
        <b>${room.completedParticipants}</b>人回答済み ／ <b>${room.participantCount}</b>人参加 ／ 上限${room.maxParticipants}人
      </div>
      ${questionSubmissionNotice()}
      <button class="challenge-secondary" data-action="refresh-manage">回答状況を更新</button>
      <p class="challenge-note">主催者用URLは回答内容を見られる秘密URLです。この端末へ保存され、30日後に無効になります。第三者へ送らないでください。</p>
    </section>
    ${hasCompletedResponses ? '' : conversationInsights}
    <section class="challenge-panel" data-testid="host-answer-management">
      <h2>参加者の回答</h2>
      ${state.participants.length ? `
        <div class="challenge-participant-list">
          ${state.participants.map((participant) => participantDetail(participant, room.cards)).join('')}
        </div>
      ` : '<p class="challenge-empty">まだ参加者はいません。挑戦用URLを送って待ちましょう。</p>'}
    </section>`,
  );
}

function hostConversationInsightsView(participants, cards) {
  const insights = buildQuestionConversationInsights(cards, participants);
  const copy = isEnglish
    ? {
      label: 'CONVERSATION STARTERS',
      title: 'Conversation starters from the answer review',
      lead: 'Use the answer patterns to start the next conversation.',
      count: `${insights.completedCount} completed responses`,
      waiting: numberedCopy('Highlights appear after at least two people finish all 10 questions.', cards.length),
      all: numberedCopy('View counts and percentages for all 10 questions', cards.length),
      talk: 'Talk about this answer',
      correct: 'Creator’s answer',
      choiceStat: (count, total) => `${count} (${choicePercentage(count, total)})`,
      splitLabel: 'Most divided predictions',
      leastLabel: 'Fewest correct predictions',
      surpriseLabel: 'Question with the most unexpected choice',
      splitSummary: (question) => `${question.activeChoiceCount} choices received votes; the largest group had ${question.topCount}.`,
      leastSummary: (question) => `${question.correctCount} of ${question.total} predicted the creator’s answer.`,
      surpriseSummary: (question) => {
        const choice = question.card.choices[question.unexpectedChoiceIndex];
        return `The most common unexpected answer was “${choice}” with ${question.unexpectedCount}.`;
      },
    }
    : {
      label: '会話のきっかけ',
      title: '答え合わせから、会話のきっかけ',
      lead: '順位ではなく、みんなの答え合わせを次の会話のきっかけに。',
      count: `${insights.completedCount}人の回答を集計`,
      waiting: numberedCopy('2人以上が10問を答え終えると、会話のきっかけになる問題を表示します。', cards.length),
      all: numberedCopy('10問すべての人数・割合を見る', cards.length),
      talk: 'この答えについて話してみよう',
      correct: '出題者の答え',
      choiceStat: (count, total) => `${count}人（${choicePercentage(count, total)}）`,
      splitLabel: '一番予想が割れた問題',
      leastLabel: '最も正解者が少なかった問題',
      surpriseLabel: '一番意外な選択肢が選ばれた問題',
      splitSummary: (question) => `${question.activeChoiceCount}つの選択肢に分かれ、最多でも${question.topCount}人でした。`,
      leastSummary: (question) => `${question.total}人中${question.correctCount}人が出題者の答えを当てました。`,
      surpriseSummary: (question) => {
        const choice = question.card.choices[question.unexpectedChoiceIndex];
        return `正解以外では「${choice}」が${question.unexpectedCount}人で最多でした。`;
      },
    };
  const highlights = [
    insights.highlights.split && {
      kind: 'split',
      label: copy.splitLabel,
      summary: copy.splitSummary(insights.highlights.split),
      question: insights.highlights.split,
    },
    insights.highlights.leastCorrect && {
      kind: 'least-correct',
      label: copy.leastLabel,
      summary: copy.leastSummary(insights.highlights.leastCorrect),
      question: insights.highlights.leastCorrect,
    },
    insights.highlights.surprising && {
      kind: 'surprising',
      label: copy.surpriseLabel,
      summary: copy.surpriseSummary(insights.highlights.surprising),
      question: insights.highlights.surprising,
    },
  ].filter(Boolean);

  return `<section class="challenge-panel challenge-conversation-insights" data-testid="host-conversation-insights">
    <span class="challenge-section-label">${copy.label}</span>
    <h2>${copy.title}</h2>
    <p class="challenge-conversation-lead">${copy.lead}</p>
    <p class="challenge-conversation-count">${copy.count}</p>
    ${highlights.length
      ? `<div class="challenge-insight-grid">
          ${highlights.map((highlight) => insightCardView(highlight, copy)).join('')}
        </div>`
      : `<p class="challenge-empty">${copy.waiting}</p>`}
    ${insights.completedCount
      ? `<details class="challenge-all-distributions">
          <summary>${copy.all}</summary>
          <div class="challenge-all-distribution-list">
            ${insights.questions.map((question) => questionDistributionView(question, copy)).join('')}
          </div>
        </details>`
      : ''}
  </section>`;
}

function insightCardView(highlight, copy) {
  const { question } = highlight;
  return `<article class="challenge-insight-card is-${highlight.kind}" data-insight-kind="${highlight.kind}">
    <span class="challenge-insight-label">${escapeHtml(highlight.label)}</span>
    <h3>Q${question.index + 1} ${escapeHtml(translateText(question.card.title))}</h3>
    <p>${escapeHtml(highlight.summary)}</p>
    ${choiceCountListView(question, copy)}
    <p class="challenge-conversation-prompt"><span aria-hidden="true">💬</span> ${copy.talk}</p>
  </article>`;
}

function questionDistributionView(question, copy) {
  return `<article class="challenge-question-distribution">
    <h3>Q${question.index + 1} ${escapeHtml(translateText(question.card.title))}</h3>
    ${choiceCountListView(question, copy)}
  </article>`;
}

function choiceCountListView(question, copy) {
  return `<ul class="challenge-choice-counts">
    ${question.card.choices.map((choice, index) => `<li class="${index === question.correctIndex ? 'is-correct' : ''}">
      <span><i style="background:${COLORS[index]}"></i>${escapeHtml(choice)}</span>
      <b>${copy.choiceStat(question.counts[index] || 0, question.total)}</b>
      ${index === question.correctIndex ? `<small>${copy.correct}</small>` : ''}
    </li>`).join('')}
  </ul>`;
}

function choicePercentage(count, total) {
  if (!total) return '0%';
  const percentage = Math.round((Number(count || 0) / Number(total)) * 1000) / 10;
  return `${Number.isInteger(percentage) ? percentage : percentage.toFixed(1)}%`;
}

function questionSubmissionNotice() {
  if (!state.questionSubmissionStatus) return '';
  const messages = {
    sending: '掲載候補のお題を運営へ送信しています。',
    sent: `掲載候補として${state.questionSubmissionCount}問を運営へ送信しました。承認されるまで公開ライブラリには追加されません。`,
    empty: '掲載候補の送信に同意しましたが、自作・編集したお題がないため送信対象はありませんでした。',
    failed: 'クイズは作成できましたが、掲載候補のお題は通信エラーで送信できませんでした。',
    blocked: 'クイズは作成できましたが、掲載候補に個人情報らしい内容を検知したため運営へ送信しませんでした。',
  };
  const retry = state.questionSubmissionStatus === 'failed'
    ? '<button class="challenge-secondary" data-action="retry-question-submit">お題候補の送信を再試行</button>'
    : '';
  return `<div class="challenge-note" role="status" data-testid="question-submission-status">
    ${escapeHtml(messages[state.questionSubmissionStatus] || '')}${retry}
  </div>`;
}

function participantDetail(participant, cards) {
  return `<details class="challenge-participant" data-participant-details="${escapeHtml(participant.id)}">
    <summary>
      <span>${escapeHtml(participant.name)}<small>${participant.rankingParticipating ? '理解度ボード掲載' : '理解度ボード非掲載'}</small></span>
      <b>${participant.submitted ? `${participant.score}/${cards.length}問` : '回答中'}</b>
    </summary>
    ${participant.submitted ? `<ol>
      ${participant.answers.map((answer, index) => `
        <li class="${answer.match ? 'is-correct' : ''}">
          <span>Q${index + 1} ${escapeHtml(translateText(cards[index].title))}</span>
          <b>${escapeHtml(cards[index].choices[answer.selected])}</b>
          <small>${answer.match ? '正解' : `正解：${escapeHtml(cards[index].choices[answer.correct])}`}</small>
        </li>
      `).join('')}
    </ol>` : `<p>${escapeHtml(numberedCopy('まだ10問の回答を終えていません。', cards.length))}</p>`}
  </details>`;
}

function joinView() {
  if (!state.room) return errorView();
  const room = state.room;
  if (room.full && !state.participantToken) {
    return shell(
      'FULL',
      '参加受付は終了しました',
      `このクイズは上限の${room.maxParticipants}人に達しました。`,
      `<section class="challenge-panel" data-testid="challenge-full-choices"><a class="challenge-primary" href="${languagePrefix}/challenge/library">10問パックから選んで作る</a><a class="challenge-secondary" href="${languagePrefix}/challenge">自分も作る</a><a class="challenge-secondary" href="/challenge/ranking?room=${room.code}">理解度ボードを見る</a></section>`,
    );
  }
  return shell(
    'CHALLENGE',
    `${room.creatorName}さんからの挑戦`,
    numberedCopy('10問に答えて、出題者のことをどれだけ分かっているか確かめよう。', room.cards.length),
    `<section class="challenge-panel">
      <p class="challenge-brand-promise">相手を理解できるまで、何度でも挑戦できる</p>
      <div class="challenge-count"><b>${room.completedParticipants}</b>人が回答済み ／ 上限${room.maxParticipants}人</div>
      <label class="challenge-label" for="participant-name">表示名（12文字まで）</label>
      <input id="participant-name" class="challenge-input" maxlength="12" autocomplete="nickname"
        placeholder="例：ゆう（本名は避けてください）" value="${escapeHtml(state.participantName)}"${nameErrorAttributes('participant-name')}>
      ${nameFieldError('participant-name')}
      <p class="challenge-note" data-testid="automatic-board-notice">${escapeHtml(boardCopy(currentLocale, 'notice'))}</p>
      <button class="challenge-primary" data-action="join">${escapeHtml(numberedCopy('10問の答え当てに挑戦する', room.cards.length))} <span>▶</span></button>
      <a class="challenge-secondary" href="/challenge/ranking?room=${room.code}">理解度ボードを見る</a>
      <p class="challenge-note">${escapeHtml(boardCopy(currentLocale, 'rule'))}</p>
      <p class="challenge-note">回答内容は答え合わせと主催者の回答確認に使用されます。本名・学校名など個人が特定できる名前は入力しないでください。回答途中はこの端末へ自動保存されます。</p>
    </section>`,
  );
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
            alt="${escapeHtml(result.participant.name)}さんの${escapeHtml(result.creatorName)}さん理解度、${result.score}/${result.answers.length}問正解、称号は${escapeHtml(isEnglish ? translateText(tier.title) : tier.title)}">`
        : `<div class="challenge-result-image-loading" role="status">
            ${state.resultImageError ? escapeHtml(state.resultImageError) : '名前と称号入りの結果画像を準備しています…'}
          </div>`}
      <p class="challenge-note">画像はこの端末内で作成します。入力した名前や回答画像をサーバーへ追加保存しません。</p>
      <a class="challenge-secondary" href="#challenge-result-share" data-testid="jump-to-result-share">この結果をシェアしよう</a>
    </section>
    ${state.error ? `<p class="challenge-error" role="alert">${escapeHtml(errorMessage(state.error))}</p>` : ''}
    <section class="challenge-role-swap" data-testid="challenge-role-swap" aria-labelledby="challenge-next-title">
      <h2 id="challenge-next-title">${escapeHtml(challengeResultCopy(currentLocale, 'heading'))}</h2>
      <div class="challenge-result-next-actions">
        <button class="challenge-primary" data-action="swap-roles">${escapeHtml(challengeResultCopy(currentLocale, 'same'))}</button>
        <a class="challenge-secondary" href="${languagePrefix}/challenge">${escapeHtml(challengeResultCopy(currentLocale, 'fresh'))}</a>
      </div>
      <p>${escapeHtml(numberedCopy('同じ10問で、今度は私が出題する', result.answers.length))}</p>
      <p>問題と選択肢だけ引き継ぎます。元の出題者の正解は引き継がれません。</p>
    </section>
    <!-- 2026-11-22（本人の決定・Gemini 見直し21）：シェアは「次は私が出題する」のすぐ下に（結果を見て気持ちが上がったときに押せるように） -->
    <section class="challenge-panel challenge-result-share-panel">
      <div class="challenge-result-share-wrap">
        <section class="challenge-result-share" id="challenge-result-share" data-testid="challenge-result-share"
          aria-labelledby="challenge-result-share-title">
          <span class="challenge-section-label">SHARE YOUR RESULT</span>
          <h2 id="challenge-result-share-title">この結果、友達に伝えよう</h2>
          <label class="challenge-consent" data-testid="result-share-include-score"><input type="checkbox" id="result-share-include-score"${state.resultShareIncludeScore ? ' checked' : ''}><span>共有文にも点数を入れる（画像には点数が入ります）</span></label>
          ${resultShareMarkup({ locale: currentLocale, translate: translateText, escape: escapeHtml, ready: Boolean(state.resultImageUrl), primary: RESULT_SHARE_PRIMARY.result })}

        </section>
      </div>
    </section>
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
            ${answerCrowdView(result, index)}
          </article>
        `).join('')}
      </div>
      ${answerCrowdWaitView(result)}
      <section class="challenge-ai-review" data-testid="challenge-ai-review" aria-labelledby="challenge-ai-review-title">
        <span class="challenge-section-label">REVIEW</span>
        <h2 id="challenge-ai-review-title">答え合わせレポート</h2>
        <p class="challenge-ai-review-lead">${escapeHtml(numberedCopy('10問の一致・すれ違いから作成', result.answers.length))}</p>
        <div>
          ${reviewLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
        </div>
        <small>回答内容をもとに用意された文章から総評を作成しています。</small>
        ${answerCheckGuideLink()}
      </section>
    </section>
    </details>
    <section class="challenge-panel">
      <button class="challenge-secondary" data-action="retry-challenge">もう一度、答えを予想する</button>
      <p class="challenge-result-retry-note">${escapeHtml(result.participant?.rankingParticipating ? boardCopy(currentLocale, 'rule') : boardCopy(currentLocale, 'legacy'))}</p>
      <!-- 2026-11-27（Codex 見直し 11/26 ①-7）：再挑戦を始めると、前回の答えは出題者の回答管理から消える（途中でやめても）。先に知らせる -->
      <p class="challenge-note" data-testid="retry-clears-answers">${escapeHtml(translateText('もう一度答えはじめると、前回の答えは出題者の回答管理に表示されなくなります。'))}</p>
      <a class="challenge-secondary" href="/challenge/ranking?room=${result.code}">理解度ボードを見る</a>
      <a class="challenge-secondary" href="/">トップへ戻る</a>
    </section>
  `;
}

// 2026-12-03 (Astra #2-4): right after the answer check, one question to keep talking and the "answer check tips" article.
// The article is written in Japanese only, so other languages show nothing here.
function answerCheckGuideLink() {
  if (currentLocale !== 'ja') return '';
  return `<p class="challenge-note" data-testid="answer-check-guide">外れた問題は「なんでそっちを選んだの？」と理由をひと言だけ聞くと、話が広がります。<a href="/guide/kind-questions-and-answer-check">答え合わせのコツを読む</a></p>`;
}

// Respondents see aggregated choice shares only when the server returns them
// (3 or more completed answers); individual answers are never sent.
function answerCrowdView(result, index) {
  const question = result.answerStats?.questions?.[index];
  const answer = result.answers[index];
  if (!question || !question.total || !answer) return '';
  return `<div class="challenge-result-crowd" data-testid="challenge-result-crowd">
    <span class="challenge-result-crowd-label">みんなの答え</span>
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

function understandingBoard(participants, count) {
  const completed = state.mode === 'result' ? state.result?.completedParticipants : state.room?.completedParticipants;
  return `<section class="challenge-panel challenge-understanding-board" data-testid="understanding-board" aria-labelledby="understanding-board-title">
    <div class="challenge-board-header">
      <div class="challenge-board-heading"><span class="challenge-board-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 17v-4m7 4V7m7 10v-7M4 21h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span><h2 id="understanding-board-title">理解度ボード</h2></div>
      <button class="challenge-secondary challenge-board-refresh" data-action="refresh-board" aria-label="理解度ボードを更新" title="理解度ボードを更新"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.8-1L20 9M4 15l2.1 3A7 7 0 0 0 17.9 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="challenge-board-control-label">理解度ボードを更新</span></button>
    </div>
    <p class="challenge-note challenge-board-note">${escapeHtml(boardCopy(currentLocale, 'rule'))}</p>
    ${participants.length ? `<ol class="challenge-ranking-list" role="list">${participants.map((p, index) => `<li><span class="challenge-board-rank" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><b>${escapeHtml(p.name)}</b><strong class="challenge-board-score"><span>${p.score}</span><span class="challenge-board-denominator">/${count}</span></strong></li>`).join('')}</ol>` : !completed ? `<p class="challenge-empty" data-testid="board-first-friend-prompt">${escapeHtml(challengeCopy(currentLocale, 'first'))}</p>` : '<p class="challenge-empty">理解度ボードに載せた回答者はまだいません。</p>'}
  </section>`;
}

async function refreshBoard() {
  const { roomCode, mode } = state;
  const response = await fetch(`/api/challenge/rooms/${roomCode}/ranking`);
  const data = await response.json();
  if (state.roomCode !== roomCode || state.mode !== mode) return;
  if (!response.ok) throw new Error(data.error || 'room-not-found');
  // 2026-12-03 (Astra #1-7): a successful refresh also updates the finished count (used by the empty-board text) and clears an earlier refresh error
  const completed = Number(data.room?.completedParticipants);
  const patch = { ranking: data.participants || [], error: '' };
  if (Number.isFinite(completed)) {
    if (state.room) patch.room = { ...state.room, completedParticipants: completed };
    if (state.mode === 'result' && state.result) patch.result = { ...state.result, completedParticipants: completed };
  }
  setState(patch);
}

function rankingView() {
  if (!state.room) return errorView();
  return shell('UNDERSTANDING BOARD', '理解度ボード', '',
    `${understandingBoard(state.ranking, state.room.questionCount || QUESTION_COUNT)}
    <section class="challenge-panel">
      <a class="challenge-secondary" href="/challenge?room=${state.room.code}">このクイズに挑戦する</a>
      <button class="challenge-secondary" data-action="copy-url" data-copy-value="${escapeHtml(tagShareUrl(challengeUrl(state.room.code), 'copy', 'board'))}">挑戦用URLをコピー</button>
      <a class="challenge-secondary" href="/challenge">自分も作る</a>
    </section>
    ${boardLaterView(state.room.code)}`);
}

function weeklyPacksView() {
  const week = weeklyQuestionPacks(isEnglish);
  const packs = questionCatalogReady ? week.packs.filter(pack => questionPackCards(allCards, pack.slug, isEnglish, QUESTION_COUNT).length === QUESTION_COUNT) : [];
  return `<section class="challenge-panel" data-testid="weekly-question-packs">
    <h2>${escapeHtml(challengeCopy(currentLocale, 'weekly'))}</h2><time datetime="${week.weekStart}">${week.weekStart}</time>
    ${packs.length ? `<div class="challenge-library">${packs.map(pack => `<article><h3>${escapeHtml(translateText(pack.title))}</h3><p>${escapeHtml(translateText(pack.description))}</p><a class="challenge-secondary" href="${languagePrefix}/challenge?pack=${encodeURIComponent(pack.slug)}">${escapeHtml(translateText('この10問で作る'))}</a></article>`).join('')}</div>` : `<p>${escapeHtml(challengeCopy(currentLocale, 'empty'))}</p>`}
  </section>`;
}

function libraryView() {
  const packs = questionPacks(isEnglish);
  return shell(
    '10 QUESTION PACKS',
    'お題ライブラリ',
    'テーマを選ぶだけで、10問をまとめてクイズにできます。',
    `${weeklyPacksView()}<section class="challenge-panel">
      <p class="challenge-library-status">気分や相手に合うパックを選んでください。選んだ10問ですぐにクイズを作れます。</p>
      <div class="challenge-library challenge-pack-library" data-testid="question-library">
        ${packs.map((pack, packIndex) => {
          const cards = questionCatalogReady ? questionPackCards(allCards, pack.slug, isEnglish, QUESTION_COUNT) : [];
          return `<article class="challenge-library-card challenge-pack-card" data-pack="${escapeHtml(pack.slug)}">
              <img src="${escapeHtml(pack.image)}" width="640" height="360" loading="${packIndex === 0 ? 'eager' : 'lazy'}" fetchpriority="${packIndex === 0 ? 'high' : 'auto'}" decoding="async"
                alt="${escapeHtml(isEnglish ? currentLocale === 'en' ? pack.title + ' illustration' : translateText(pack.title) : pack.title + 'のイメージ画像')}">
            <div class="challenge-pack-copy">
              <span class="challenge-pack-count">10問パック</span>
              <h2>${['ja', 'en', 'es', 'pt'].includes(currentLocale) ? `<a href="${languagePrefix}/challenge/library/${encodeURIComponent(pack.slug)}" style="color:inherit;text-decoration:underline;text-underline-offset:.18em">${escapeHtml(pack.title)}</a>` : escapeHtml(pack.title)}</h2><!-- 2026-11-22（Gemini 見直し24）：題からパックの詳しいページ（会話のネタ・送り方）へ -->
              <p>${escapeHtml(pack.description)}</p>
              <details${questionCatalogReady ? '' : ' inert'}>
                <summary>入っている10問を見る</summary>
                <ol>${cards.map((card) => `<li>${escapeHtml(translateText(card.title))}</li>`).join('')}</ol>
              </details>
            </div>
            <div class="challenge-pack-actions">
              <a href="${languagePrefix}/challenge?pack=${encodeURIComponent(pack.slug)}">この10問で作る</a>
            </div>
          </article>`;
        }).join('')}
      </div>
      ${publicQuestionExamplesView()}
      ${recentQuestionTrendsView()}
      <a class="challenge-primary" href="${languagePrefix}/challenge">パックを使わず1問ずつ選ぶ</a>
    </section>`,
  );
}

function publicQuestionExamplesView() {
  return '<section class="challenge-library-examples" data-testid="public-question-examples"><h2>遊び方</h2><p>遊び方の見本です。実際の回答・利用実績ではありません。</p>' + /* 2026-12-03 (Astra #1-9): only after the review status of the questions has been read */ (questionCatalogReady ? publicQuestionExamples(allCards, isEnglish) : []).map(card => '<article class="challenge-trend-group"><h3>' + escapeHtml(translateText(card.title)) + '</h3><ol>' + card.choices.map(choice => '<li>' + escapeHtml(translateText(choice)) + '</li>').join('') + '</ol><p><strong>' + escapeHtml(translateText(card.choices[0])) + '</strong> = <strong>' + escapeHtml(translateText(card.choices[0])) + '</strong> → ○</p><p>答え合わせの例：出題者と同じ選択肢を選ぶと1問正解です。</p></article>').join('') + '</section>';
}

function recentQuestionTrendsView() {
  const groups = buildRecentQuestionGroups(allCards, state.questionTrends, 4);
  const sections = [{
    key: 'weekly',
    title: '今週よく選ばれたお題',
    description: '今週、作成されたクイズへよく入ったお題です。',
    items: groups.weekly,
  }, {
    key: 'low-skip',
    title: 'スキップ率が低いお題',
    description: '表示されたとき、そのまま選ばれやすかったお題です。',
    items: groups.lowSkip,
  }, {
    key: 'recent',
    title: '最近追加されたお題',
    description: '管理画面で最近採用された新しいお題です。',
    items: groups.recent,
  }].filter(section => section.items.length > 0);
  return `<section class="challenge-recent-trends" data-testid="recent-question-trends" ${sections.length ? '' : 'hidden'} aria-labelledby="recent-question-trends-title" aria-busy="${!state.questionTrendsLoaded}">
    <div class="challenge-recent-heading">
      <span class="challenge-pack-count">採用済みのお題だけ</span>
      <h2 id="recent-question-trends-title">最近人気</h2>
      <p>みんなの選び方を参考に、1問からクイズへ追加できます。</p>
    </div>
    <div class="challenge-trend-groups">
      ${sections.map((section) => trendGroupView(section)).join('')}
    </div>
  </section>`;
}

function trendGroupView(section) {
  return `<article class="challenge-trend-group" data-trend-group="${section.key}">
    <h3>${section.title}</h3>
    <p>${section.description}</p>
    ${section.items.length ? `<ul>
      ${section.items.map(({ card }) => `<li data-question-id="${escapeHtml(card.id)}">
        <div>
          <small>${escapeHtml(card.category || 'みんなのお題')}</small>
          <b>${escapeHtml(translateText(card.title))}</b>
        </div>
        <a href="${languagePrefix}/challenge?question=${encodeURIComponent(card.id)}">このお題を入れて作る</a>
      </li>`).join('')}
    </ul>` : '<p class="challenge-trend-empty">データが集まると表示します。</p>'}
  </article>`;
}

function scheduleLibraryTrends() {
  const section = app.querySelector('[data-testid="recent-question-trends"]');
  if (!section) return;
  const load = async () => {
    state.questionTrends = await loadQuestionTrendMetrics(isEnglish ? 'en' : 'ja');
    state.questionTrendsLoaded = true;
    if (state.mode !== 'library' || !section.isConnected) return;
    // Update only the optional statistics. Do not rebuild packs or close a
    // visitor's expanded question list when the background response arrives.
    const template = document.createElement('template');
    template.innerHTML = recentQuestionTrendsView();
    const updated = template.content.firstElementChild;
    section.replaceWith(updated);
    localizeDom(updated);
  };
  const anchor = app.querySelector('[data-testid="public-question-examples"]');
  if (typeof window.IntersectionObserver !== 'function' || !anchor) { void load(); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    void load();
  }, { rootMargin: '300px' });
  observer.observe(anchor);
}

function errorView() {
  // 2026-11-27 (Codex review 11/26 #2-7): say which case it is, and leave a way to keep playing
  // (the question packs, or making one's own). A connection problem gets a reload button instead.
  const notFound = state.error === 'room-not-found';
  const knownError = notFound || ['manage-forbidden', 'participant-forbidden', 'room-full'].includes(state.error);
  const lead = notFound
    ? 'このURLのクイズは見つからないか、期限が切れています。送ってくれた人に新しいURLをもらうか、ほかのお題で遊べます。'
    : knownError ? errorMessage(state.error)
      : 'つながりにくくなっている可能性があります。少し待ってから、もう一度読み込んでください。';
  return shell(
    'ERROR',
    'クイズを開けませんでした',
    lead,
    `<section class="challenge-panel" data-testid="challenge-error-choices">
      ${knownError ? '' : '<button class="challenge-primary" type="button" data-action="reload-page">もう一度読み込む</button>'}
      <a class="${knownError ? 'challenge-primary' : 'challenge-secondary'}" href="${languagePrefix}/challenge/library">10問パックから選んで作る</a>
      <a class="challenge-secondary" href="${languagePrefix}/challenge">新しいクイズを作る</a>
    </section>`,
  );
}

function bindEvents() {
  bindPersonalLibrary();
  document.querySelector('[data-action="reload-page"]')?.addEventListener('click', () => location.reload());
  const resultDetails = app.querySelector('[data-testid="challenge-result-details"]');
  resultDetails?.addEventListener('toggle', () => { state.resultDetailsOpen = resultDetails.open; });
  document.querySelector('[data-action="start-create"]')?.addEventListener('click', startCreate);
  // 2026-12-03 (Astra #1-1): going back to the name screen in the middle of creating keeps the chosen questions and answers;
  // pressing the start button then only renames the draft and returns to the same question.
  document.querySelector('[data-action="back-create"]')?.addEventListener('click', () => setState({
    mode: 'create',
    error: '',
    editingQuestion: false,
    renamingDraft: true,
  }));
  document.querySelector('[data-action="skip-question"]')?.addEventListener('click', skipCreatorQuestion);
  document.querySelector('[data-action="edit-question"]')?.addEventListener('click', () => {
    captureCreatorConsent();
    const original = structuredClone(state.cards[state.questionIndex]);
    const cards = state.cards.slice();
    cards[state.questionIndex] = { ...original, personalQuestion:true, personalSubmissionConsent:original.personalQuestion === true && original.personalSubmissionConsent === true };
    setState({
      cards,
      editingQuestion: true,
      editingOriginalCard: original,
      error: '',
    });
    // 2026-11-21 (Codex review #18): keep the keyboard position — move into the question field.
    document.getElementById('builder-question')?.focus();
  });
  document.querySelector('[data-action="custom-question"]')?.addEventListener('click', () => {
    captureCreatorConsent();
    const cards = state.cards.slice();
    const original = structuredClone(cards[state.questionIndex]);
    cards[state.questionIndex] = {
      id: `USR${Date.now()}${state.questionIndex}`,
      sourceId: '',
      category: '自作のお題',
      personalQuestion: true,
      personalSubmissionConsent: false,
      title: '',
      choices: ['', '', '', '', ''],
    };
    setState({ cards, editingQuestion: true, editingOriginalCard: original, error: '' });
    document.getElementById('builder-question')?.focus();
  });
  document.querySelector('[data-action="save-question-edit"]')?.addEventListener('click', saveCreatorQuestionEdit);
  document.querySelector('[data-action="cancel-question-edit"]')?.addEventListener('click', cancelCreatorQuestionEdit);
  document.querySelector('[data-action="previous-builder-question"]')?.addEventListener('click', previousBuilderQuestion);
  document.querySelectorAll('[data-action="builder-answer"]').forEach((button) => {
    const questionIndex = state.questionIndex;
    button.addEventListener('click', (event) => {
      if (event.detail > 1 || state.questionIndex !== questionIndex) return;
      answerQuestion(Number(button.dataset.choice));
    });
  });
  document.querySelector('[data-action="finish-early"]')?.addEventListener('click', () => {
    const count = answeredQuestionCount(state.cards, state.answers);
    if (!state.loading && count && answerGapBeforeLater(state.cards, state.answers) < 0) { captureCreatorConsent(); setState({ finishCount: count, error: '' }); }
  });
  document.querySelector('[data-action="cancel-finish"]')?.addEventListener('click', () => setState({ finishCount: 0 }));
  document.querySelector('[data-action="confirm-finish"]')?.addEventListener('click', () => {
    const count = answeredQuestionCount(state.cards, state.answers);
    if (count && count === state.finishCount && answerGapBeforeLater(state.cards, state.answers) < 0) createChallengeRoom(state.answers.slice(0, count));
  });
  document.querySelector('[data-action="resume-create"]')?.addEventListener('click', resumeCreate);
  document.querySelector('[data-action="delete-draft"]')?.addEventListener('click', deleteCreatorDraft);
  document.querySelector('[data-action="previous-question"]')?.addEventListener('click', previousQuestion);
  document.querySelectorAll('[data-action="jump-question"]').forEach((button) => {
    button.addEventListener('click', () => jumpQuestion(button.dataset.kind, Number(button.dataset.index)));
  });
  document.querySelectorAll('[data-action="answer"]').forEach((button) => {
    const questionIndex = state.questionIndex;
    button.addEventListener('click', (event) => {
      // A fast response may render the next question before the second click lands.
      if (event.detail > 1 || state.questionIndex !== questionIndex) return;
      answerQuestion(Number(button.dataset.choice));
    });
  });
  document.querySelectorAll('[data-action="copy-url"], [data-action="copy-ranking"]').forEach((button) => {
    button.addEventListener('click', () => copyValue(button));
  });
  document.querySelector('[data-action="save-recent-challenge"]')?.addEventListener('click', saveRecentChallenge);
  document.querySelector('[data-action="save-board-later"]')?.addEventListener('click', (event) => saveBoardLater(event.currentTarget.dataset.room));
  document.querySelector('[data-action="forget-board-later"]')?.addEventListener('click', (event) => forgetBoardLater(event.currentTarget.dataset.room));
  document.querySelector('[data-action="refresh-manage"]')?.addEventListener('click', loadManageRoom);
  document.querySelector('[data-action="retry-question-submit"]')?.addEventListener('click', submitCreatorQuestionCandidates);
  document.querySelector('[data-action="report-question"]')?.addEventListener('click', (event) => reportQuestion(event.currentTarget));
  document.querySelector('[data-action="join"]')?.addEventListener('click', joinRoom);
  document.querySelector('[data-action="refresh-board"]')?.addEventListener('click', () => {
    refreshBoard().catch(error => setState({ error: error.message }));
  });
  document.querySelector('[data-action="retry-challenge"]')?.addEventListener('click', retryChallenge);
  document.querySelector('[data-action="swap-roles"]')?.addEventListener('click', startRoleSwap);
  bindResultShare(app, {
    translate: translateText,
    beforeAction: () => state.mode === 'manage' ? Boolean(state.room) : Boolean(state.result),
    getPayload: () => state.mode === 'manage' && state.room
      ? { ...challengeInvitePayload({ origin: location.origin, locale: currentLocale, room: state.room,
        src: invitationImage.key === invitationKey() ? invitationImage.src : '', translate: translateText }),
        storySrc: invitationImage.key === invitationKey() ? invitationImage.storySrc || '' : '',
        storyFilename: 'watachan-challenge-invitation-story.png', campaign: 'invite' }
      : state.result ? resultSharePayload() : null,
    track: (action, outcome) => {
      if (outcome === 'pressed') trackShareButtonPress(action);
      if (state.mode === 'manage') {
        if (['handed-off-image', 'handed-off-link', 'copied', 'open-requested'].includes(outcome)) trackChallengeShare(action, 'challenge_invite');
        return;
      }
      trackAnalyticsEvent('result_share_action', { game_type: 'challenge', action, outcome });
      if (['download-requested', 'handed-off-save'].includes(outcome)) trackDailyResultAction('result_image_save_requested');
    },
  });
}

function startCreate() {
  const name = document.getElementById('creator-name')?.value.trim().slice(0, 12) || '';
  if (!name) return showNameRequired('creator-name', { creatorName: '' });
  if (state.renamingDraft && Array.isArray(state.cards) && state.cards.length === QUESTION_COUNT) {
    const renamed = { ...state, creatorName: name, error: '', mode: 'creator-edit', editingQuestion: false, renamingDraft: false };
    saveCreatorDraft(renamed);
    return setState(renamed);
  }
  if (allCards.length < QUESTION_COUNT) return setState({ error: 'questions-unavailable' });
  const preferredPack = questionPackBySlug(preferredPackSlug, isEnglish);
  let packedCards = questionPackCards(allCards, preferredPackSlug, isEnglish, QUESTION_COUNT);
  // 2026-12-03 (Astra prev #1-11): as the pack page says, when some pack questions are under review, other public
  // questions fill the quiz up to 10 (before, creation stopped with an error).
  if (preferredPack && packedCards.length > 0 && packedCards.length < QUESTION_COUNT) {
    const used = new Set(packedCards.map((card) => String(card.id)));
    packedCards = [...packedCards, ...pickChallengeCards(allCards.filter((card) => !used.has(String(card.id))), QUESTION_COUNT - packedCards.length)];
  }
  if (preferredPack && packedCards.length !== QUESTION_COUNT) {
    return setState({ error: 'questions-unavailable' });
  }
  const preferredCard = allCards.find((card) => card.id === preferredCardId);
  const pool = preferredCard ? allCards.filter((card) => card.id !== preferredCard.id) : allCards;
  const cards = (packedCards.length === QUESTION_COUNT
    ? packedCards
    : preferredCard
      ? [preferredCard, ...pickChallengeCards(pool, QUESTION_COUNT - 1)]
      : pickChallengeCards(pool, QUESTION_COUNT)).map(toCreatorDraftCard);
  const next = {
    creatorName: name,
    cards,
    answers: [],
    questionIndex: 0,
    error: '',
    mode: 'creator-edit',
    questionSubmissionConsent: true,
    editingQuestion: false,
    editingOriginalCard: null,
  };
  saveCreatorDraft(next);
  setState(next);
}

function captureCreatorConsent() {
  const general = document.getElementById('question-submit-consent');
  if (general) state.questionSubmissionConsent = general.checked === true;
  const personal = document.getElementById('personal-submit-consent');
  if (personal && state.cards[state.questionIndex]?.personalQuestion) {
    state.cards[state.questionIndex].personalSubmissionConsent = personal.checked === true;
  }
}

function captureCreatorEdit() {
  if (state.mode !== 'creator-edit') return;
  captureCreatorConsent();
  state.cards = state.cards.map((card, index) => ({
    ...card,
    title: editedQuestionValue(document.querySelector(`[data-question="${index}"]`)?.value, card.title, translateText),
    choices: card.choices.map((choice, choiceIndex) => (
      editedQuestionValue(document.querySelector(`[data-option="${index}:${choiceIndex}"]`)?.value, choice, translateText)
    )),
  }));
}

function autoSaveCreatorEdit() {
  const raw = { title: app.querySelector('[data-question]')?.value, choices: Array.from(app.querySelectorAll('[data-option]'), input => input.value) };
  captureCreatorEdit();
  const card = state.cards[state.questionIndex];
  if (!card?.title || card.choices.length !== 5 || card.choices.some((choice) => !choice)) {
    return false;
  }
  const original = state.editingOriginalCard;
  const changed = !original || card.id !== original.id || card.title !== original.title || card.choices.some((choice,index) => choice !== original.choices[index]);
  if (!changed && !original?.personalQuestion) state.cards[state.questionIndex] = original;
  else {
    const result = autoSavePersonalQuestion(personalStorage, { ...card, title:raw.title, choices:raw.choices });
    state.cards[state.questionIndex] = result.card;
  }
  if (changed) { const answers = state.answers.slice(); delete answers[state.questionIndex]; state.answers = answers; }
  saveCreatorDraft(state);
  return true;
}

function saveCreatorQuestionEdit() {
  if (state.mode !== 'creator-edit' || !state.editingQuestion || state.personalView || state.loading) return;
  if (!autoSaveCreatorEdit()) return setState({error:'question-incomplete'});
  const next = { editingQuestion: false, editingOriginalCard: null, personalError:'', personalMessage:'', error: '' };
  saveCreatorDraft({ ...state, ...next });
  setState(next);
  document.querySelector('[data-action="edit-question"]')?.focus();
}

function cancelCreatorQuestionEdit() {
  captureCreatorConsent();
  const cards = state.cards.slice();
  if (state.editingOriginalCard) cards[state.questionIndex] = state.editingOriginalCard;
  const next = { cards, editingQuestion: false, editingOriginalCard: null, error: '' };
  saveCreatorDraft({ ...state, ...next });
  setState(next);
  document.querySelector('[data-action="edit-question"]')?.focus();
}

function skipCreatorQuestion(options = {}) {
  captureCreatorConsent();
  const currentQuestionId = String(state.cards[state.questionIndex]?.sourceId || '');
  if (options?.trackSkip !== false && currentQuestionId) {
    recordQuestionSelectionEvent(currentQuestionId, 'challenge', 'skipped');
  }
  const usedIds = new Set(state.cards.map((card, index) => (
    index === state.questionIndex ? '' : String(card.sourceId || card.id)
  )).filter(Boolean));
  const pool = allCards.filter((card) => !usedIds.has(String(card.id))
    && String(card.id) !== String(state.cards[state.questionIndex]?.sourceId || ''));
  const replacement = pickChallengeCards(pool.length ? pool : allCards, 1)[0];
  if (!replacement) return setState({ error: 'questions-unavailable' });
  const cards = state.cards.slice();
  const answers = state.answers.slice();
  cards[state.questionIndex] = toCreatorDraftCard(replacement);
  delete answers[state.questionIndex];
  const next = { cards, answers, editingQuestion: false, editingOriginalCard: null, error: '' };
  saveCreatorDraft({ ...state, ...next });
  setState(next);
}

// 2026-11-30：出題者は進み具合の点を押すと、答えた問題に戻れる（挑戦者は答えを送っているので戻れない・点は表示だけ）
function progressDots(kind) {
  return Array.from({ length: state.cards.length }, (_, index) => {
    const cls = index <= state.questionIndex ? 'is-active' : '';
    const canJump = kind && index !== state.questionIndex && (index < state.questionIndex || Number.isInteger(state.answers[index]));
    return canJump
      ? `<span class="${cls}"><button type="button" class="challenge-progress-jump" data-action="jump-question" data-kind="${kind}" data-index="${index}" aria-label="Q${index + 1}"></button></span>`
      : `<span class="${cls}"></span>`;
  }).join('');
}

function jumpQuestion(kind, index) {
  if (state.loading || state.finishCount || !Number.isInteger(index) || index < 0 || index >= state.cards.length || index === state.questionIndex) return;
  if (index > state.questionIndex && !Number.isInteger(state.answers[index])) return;
  if (kind === 'builder') {
    captureCreatorConsent();
    const next = { questionIndex: index, editingQuestion: false, error: '' };
    saveCreatorDraft({ ...state, ...next });
    return setState(next);
  }
  setState({ questionIndex: index });
  saveCurrentProgress({ questionIndex: index });
}

function previousBuilderQuestion() {
  if (state.questionIndex <= 0) return;
  captureCreatorConsent();
  const next = { questionIndex: state.questionIndex - 1, editingQuestion: false, error: '' };
  saveCreatorDraft({ ...state, ...next });
  setState(next);
}

function toCreatorDraftCard(card) {
  return {
    ...card,
    sourceId: card.id,
    ...(/^USR/.test(card.id || '') ? { personalQuestion: true, personalSubmissionConsent: false } : {}),
    choices: card.choices.slice(0, 5),
  };
}

function resumeCreate() {
  pendingRoleSwap = null;
  const draft = creatorDraft();
  if (!draft) return setState({ error: 'draft-not-found' });
  const swap = replaceUnavailableDraftCards(draft.cards, draft.answers);
  const questionIndex = swap.firstIndex >= 0
    ? swap.firstIndex
    : Math.min(Math.max(Number(draft.questionIndex) || 0, 0), draft.cards.length - 1);
  if (swap.replaced) saveCreatorDraft({ ...draft, cards: swap.cards, answers: swap.answers, questionIndex });
  setState({
    mode: 'creator-edit',
    creatorName: draft.creatorName,
    cards: swap.cards,
    answers: swap.answers,
    questionIndex,
    questionSubmissionConsent: draft.questionSubmissionConsent !== false,
    editingQuestion: false,
    error: swap.replaced ? 'draft-question-replaced' : '',
  });
}

// 2026-11-27（Codex 見直し 11/26 ①-9）：途中保存のあとに通報などで非公開になった共通のお題は、
// 再開や発行のときにそのまま使うと、自作のお題として新しいクイズに入ってしまっていた。
// 審査で非公開になったお題（一覧の hiddenIds）だけを、まだ使っていない公開中のお題に差し替え、その問題の答えだけを選び直してもらう。
// （「次は自分が出題」で引き継いだ相手の自作のお題などは、一覧になくても非公開ではないので、そのまま使う）
function replaceUnavailableDraftCards(cards, answers) {
  const list = Array.isArray(cards) ? cards : [];
  const nextAnswers = Array.isArray(answers) ? answers.slice() : [];
  const hidden = questionCatalogReady ? hiddenQuestionIdSet() : null;
  if (!hidden || !hidden.size) return { cards: list, answers: nextAnswers, replaced: 0, firstIndex: -1 };
  const unavailable = (card) => hidden.has(String(card?.sourceId || '')) || hidden.has(String(card?.id || ''));
  if (!list.some(unavailable)) return { cards: list, answers: nextAnswers, replaced: 0, firstIndex: -1 };
  const used = new Set(list.map((card) => String(card?.sourceId || '')).filter(Boolean));
  const fresh = pickChallengeCards(allCards.filter((card) => !used.has(String(card.id))), list.length);
  let replaced = 0;
  let firstIndex = -1;
  const nextCards = list.map((card, index) => {
    if (!unavailable(card) || !fresh[replaced]) return card;
    const substitute = toCreatorDraftCard(fresh[replaced]);
    replaced += 1;
    if (firstIndex < 0) firstIndex = index;
    nextAnswers[index] = null;
    return substitute;
  });
  return { cards: nextCards, answers: nextAnswers, replaced, firstIndex };
}

function deleteCreatorDraft() {
  removeStorage(CREATOR_DRAFT_KEY);
  if (pendingRoleSwap) return beginRoleSwap(pendingRoleSwap);
  setState({ error: '' });
}

function previousQuestion() {
  if (state.questionIndex <= 0) return;
  const questionIndex = state.questionIndex - 1;
  setState({ questionIndex });
  saveCurrentProgress({ questionIndex });
}

async function answerQuestion(choice) {
  if (state.loading || state.finishCount || !Number.isInteger(choice) || choice < 0 || choice > 4) return;
  if (state.mode === 'participant-answer') {
    return answerParticipantQuestion(choice);
  }

  const answers = state.answers.slice();
  answers[state.questionIndex] = choice;

  if (state.mode === 'creator-edit') {
    captureCreatorConsent();
    if (state.questionIndex < state.cards.length - 1) {
      const questionIndex = state.questionIndex + 1;
      saveCreatorDraft({ ...state, answers, questionIndex });
      trackGamePlay('challenge', 'creator');
      return setState({ answers, questionIndex, error: '' });
    }
    if (answers.length !== state.cards.length || answers.some((answer) => !Number.isInteger(answer))) return;
    trackGamePlay('challenge', 'creator');
    return createChallengeRoom(answers);
  }
}

async function answerParticipantQuestion(choice) {
  if (state.answerPending) return;
  const questionIndex = state.questionIndex;
  const answers = state.answers.slice();
  answers[questionIndex] = choice;
  quizFeedbackSoundPlayer.prime();
  setState({ answerPending: true, error: '' });
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/answer`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-challenge-participant-token': state.participantToken,
      },
      body: JSON.stringify({ questionIndex, choice }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'answer-failed');
    trackGamePlay('challenge', 'participant');
    await quizFeedbackSoundPlayer.play(data.match === true);

    if (data.completed) {
      removeStorage(participantDraftKey(state.roomCode));
      await loadResult();
      return;
    }

    const nextQuestionIndex = Number.isInteger(data.nextQuestionIndex)
      ? data.nextQuestionIndex
      : questionIndex + 1;
    const next = {
      answers,
      questionIndex: Math.min(nextQuestionIndex, state.cards.length - 1),
      answerPending: false,
      error: '',
    };
    saveParticipantDraft(next);
    setState(next);
  } catch (error) {
    // 2026-11-27（Codex 見直し 11/26 ①-3）：答えはサーバーに保存されたのに返事を受け取れなかったとき（通信の切れ・
    // 別のタブで先に答えた）は、同じ問題に残って違う答えを押すと 409 で進めなくなっていた。サーバーの進み具合に合わせて戻す。
    if (await syncParticipantProgress(questionIndex).catch(() => false)) return;
    setState({
      answerPending: false,
      mode: 'participant-answer',
      error: error.message,
    });
  }
}

async function syncParticipantProgress(failedIndex) {
  if (!state.roomCode || !state.participantToken) return false;
  const headers = { 'x-challenge-participant-token': state.participantToken };
  const resultResponse = await fetch(`/api/challenge/rooms/${state.roomCode}/result`, { headers });
  if (resultResponse.ok) {
    removeStorage(participantDraftKey(state.roomCode));
    await loadResult();
    return true;
  }
  const resumeResponse = await fetch(`/api/challenge/rooms/${state.roomCode}/join`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: '{}',
  });
  if (!resumeResponse.ok) return false;
  const data = await resumeResponse.json();
  const answerCount = Math.min(Math.max(Number(data.participant?.answerCount) || 0, 0), state.cards.length - 1);
  // この問題の答えがまだ保存されていなければ、今までどおり誤りを出して押し直してもらう
  if (answerCount <= failedIndex) return false;
  const next = { questionIndex: answerCount, answerPending: false, mode: 'participant-answer', error: '' };
  saveParticipantDraft({ ...state, ...next });
  setState(next);
  return true;
}

async function createChallengeRoom(answers) {
  const completed = completedCreatorQuiz(state.cards, answers);
  if (state.loading || !completed || completed.answers.length !== answers.length) return;
  // 2026-11-27（①-9）：作っている間に非公開になったお題があれば、発行せずに差し替えて選び直してもらう
  const swap = replaceUnavailableDraftCards(state.cards, answers);
  if (swap.replaced) {
    const next = { cards: swap.cards, answers: swap.answers, questionIndex: swap.firstIndex, editingQuestion: false, error: 'draft-question-replaced' };
    saveCreatorDraft({ ...state, ...next });
    return setState(next);
  }
  const cards = completed.cards.map((card, index) => {
    const source = allCards.find((item) => String(item.id) === String(card.sourceId || ''));
    const changed = !source || card.title !== source.title
      || card.choices.some((choice, choiceIndex) => choice !== source.choices[choiceIndex]);
    return { ...card, id: changed ? `USR${Date.now()}${index}` : source.id };
  });
  const candidates = changedQuestionCandidates(submissionEligibleCards(cards, state.questionSubmissionConsent), allCards);
  const submissionConsent = candidates.length > 0;
  setState({ loading: true, error: '' });
  try {
    const response = await fetch('/api/challenge/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ creatorName: state.creatorName, cards: publicQuizCards(cards), answers }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'create-failed');
    saveManageRoom(data.code, data.manageToken, data.room.creatorName);
    sendShareFunnel('created', currentLocale, data.code);
    removeStorage(CREATOR_DRAFT_KEY);
    replaceManageUrl(data.code, data.manageToken);
    setState({
      loading: false,
      roomCode: data.code,
      room: data.room,
      cards,
      manageToken: data.manageToken,
      participants: [],
      ranking: [],
      mode: 'manage',
      finishCount: 0,
      answers,
      questionSubmissionStatus: submissionConsent
        ? (candidates.length ? 'sending' : 'empty')
        : '',
      questionSubmissionCount: 0,
      questionSubmissionCandidates: submissionConsent ? candidates : [],
    });
    if (submissionConsent && candidates.length) submitCreatorQuestionCandidates();
  } catch (error) {
    setState({ loading: false, mode: 'creator-edit', error: error.message });
  }
}

async function submitCreatorQuestionCandidates() {
  if (!state.questionSubmissionCandidates.length) return;
  setState({ questionSubmissionStatus: 'sending' });
  try {
    const result = await submitQuestionCandidates({
      consent: true,
      sourceMode: isEnglish ? 'challenge-en' : 'challenge',
      questions: state.questionSubmissionCandidates,
    });
    setState({
      questionSubmissionStatus: 'sent',
      questionSubmissionCount: Number(result.submitted || 0),
      questionSubmissionCandidates: [],
    });
  } catch (error) {
    const blocked = error.message === 'question-personal-information-detected';
    setState({
      questionSubmissionStatus: blocked ? 'blocked' : 'failed',
      questionSubmissionCandidates: blocked ? [] : state.questionSubmissionCandidates,
    });
  }
}

async function reportQuestion(button) {
  const questionId = button?.dataset.questionId || '';
  const box = button?.closest('[data-report-box]');
  const reason = box?.querySelector('[data-report-reason]')?.value || '';
  if (!questionId || !reason) return;
  if (!localizedConfirm('このお題を通報し、確認が終わるまで公開ライブラリから非公開にしますか？')) return;
  button.disabled = true;
  try {
    await reportManagedQuestion(questionId, reason);
    allCards = allCards.filter((card) => String(card.managedQuestionId || card.id) !== questionId);
    localizedAlert('通報を受け付けました。このお題は公開ライブラリから非公開になりました。');
    skipCreatorQuestion({ trackSkip: false });
  } catch (error) {
    button.disabled = false;
    setState({ error: error.message || 'question-report-failed' });
  }
}

async function copyValue(button) {
  const value = button.dataset.copyValue || document.getElementById('share-url')?.value || '';
  const copied = await copyText(value);
  if (copied) {
    button.textContent = 'コピーしました';
    trackChallengeShare('copy', button.dataset.action === 'copy-ranking'
      ? 'challenge_board'
      : 'challenge_invite');
    return;
  }
  setState({ error: 'copy-failed' });
  // 2026-11-21 (Codex review #8): screens without the URL field (e.g. the board) show a read-only
  // copy of the URL next to the button, so the "long-press the URL field" advice can be followed.
  let input = document.getElementById('share-url');
  if (!input && value) {
    const again = [...document.querySelectorAll('[data-copy-value]')].find((item) => item.dataset.copyValue === value);
    if (again) {
      input = document.createElement('input');
      input.id = 'share-url-fallback';
      input.className = 'challenge-input';
      input.readOnly = true;
      input.value = value;
      input.setAttribute('aria-label', 'URL');
      again.after(input);
    }
  }
  input?.focus();
  input?.select();
}

async function prepareInvitationImage() {
  const key = invitationKey();
  const room = { code: state.room.code, creatorName: state.room.creatorName, cards: state.room.cards };
  const image = invitationImage = { key, src: '', busy: true, error: false };
  try {
    await document.fonts?.ready?.catch(() => {});
    const girlImage = await loadResultImage(RESULT_GIRL_IMAGE_SRC);
    const payload = challengeInvitePayload({ origin: location.origin, locale: currentLocale, room, translate: translateText });
    const canvas = await createChallengeInviteCanvas({ payload, creatorName: room.creatorName,
      locale: currentLocale, translate: translateText, girlImage, questionCount: room.cards.length });
    image.src = canvas.toDataURL('image/png');
    // The story image is optional: without it the story button saves the regular image.
    try { image.storySrc = createStoryCanvas(canvas, { locale: currentLocale, direction: document.documentElement.dir || 'ltr', crop: { x: 64, y: 48, width: 952, height: 1254 } }).toDataURL('image/png'); } catch { image.storySrc = ''; }
  } catch { image.error = true; }
  image.busy = false;
  if (state.mode === 'manage' && invitationImage === image && invitationKey() === key) render();
}

async function joinRoom() {
  if (state.loading) return;
  quizFeedbackSoundPlayer.prime();
  const name = document.getElementById('participant-name')?.value.trim().slice(0, 12) || '';
  if (!name) return showNameRequired('participant-name');
  setState({ loading: true, participantName: name, error: '' });
  try {
    const headers = { 'content-type': 'application/json' };
    if (state.participantToken) headers['x-challenge-participant-token'] = state.participantToken;
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/join`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, boardPolicy: AUTOMATIC_BOARD_POLICY }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'join-failed');
    saveParticipantToken(state.roomCode, data.participantToken);
    sendShareFunnel('joined', currentLocale, state.roomCode);
    if (data.participant.submitted) {
      setState({ participantToken: data.participantToken });
      await loadResult(data.participantToken);
      return;
    }
    const next = {
      loading: false,
      answerPending: false,
      participantToken: data.participantToken,
      participantName: data.participant.name,
      cards: state.room.cards,
      answers: [],
      questionIndex: Math.min(Number(data.participant.answerCount) || 0, state.room.cards.length - 1),
      mode: 'participant-answer',
    };
    setState(next);
    saveParticipantDraft(next);
    trackAnalyticsEvent('game_start', {
      game_type: 'challenge',
      play_mode: 'async',
      player_role: 'participant',
      question_count: state.room.cards.length,
      replay: false,
    });
  } catch (error) {
    setState({ loading: false, mode: 'join', error: error.message });
  }
}

async function retryChallenge() {
  if (!state.result || !state.participantToken) return;
  if (state.loading) return;
  setState({ loading: true, error: '' });
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/retry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-challenge-participant-token': state.participantToken },
      body: JSON.stringify({ boardPolicy: AUTOMATIC_BOARD_POLICY }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'retry-failed');
    dailyResultAttempt += 1;
    removeStorage(participantDraftKey(state.roomCode));
    const next = {
      loading: false,
      answerPending: false,
      participantName: data.participant.name,
      cards: state.room.cards,
      answers: [],
      questionIndex: 0,
      result: null,
      resultImageUrl: '',
      resultStoryUrl: '',
      resultImageBusy: false,
      resultImageError: '',
      mode: 'participant-answer',
      error: '',
    };
    saveParticipantDraft(next);
    setState(next);
    trackAnalyticsEvent('game_start', {
      game_type: 'challenge',
      play_mode: 'async',
      player_role: 'participant',
      question_count: state.room.cards.length,
      replay: true,
    });
  } catch (error) {
    setState({ loading: false, mode: 'result', error: error.message });
  }
}

// 2026-11-26 (Codex review 11/26 #1-1): the creator draft has a single slot, so swapping roles used to
// overwrite a quiz the person was still making. When a draft exists, show the start screen with its
// "resume" and "delete" buttons first; deleting the old draft then continues the role swap.
let pendingRoleSwap = null;
function startRoleSwap() {
  if (!state.result) return;
  const cards = (state.result.answers || [])
    .map((answer) => answer?.card)
    .filter((card) => card?.title && Array.isArray(card.choices) && card.choices.length >= 5)
    .slice(0, QUESTION_COUNT)
    .map(toCreatorDraftCard);
  if (!validQuizLength(cards.length)) {
    setState({ error: 'questions-unavailable' });
    return;
  }
  trackDailyResultAction('role_swap_started');
  const next = {
    mode: 'creator-edit',
    finishCount: 0,
    roomCode: '',
    room: null,
    creatorName: String(state.result.participant?.name || state.participantName || '').slice(0, 12),
    participantName: '',
    participantToken: '',
    manageToken: '',
    cards,
    answers: [],
    questionIndex: 0,
    result: null,
    resultImageUrl: '',
    resultStoryUrl: '',
    resultImageBusy: false,
    resultImageError: '',
    questionSubmissionConsent: true,
    editingQuestion: false,
    editingOriginalCard: null,
    error: '',
  };
  if (creatorDraft()) {
    pendingRoleSwap = next;
    history.replaceState(null, '', `${languagePrefix}/challenge`);
    setState({ ...next, mode: 'create', cards: [] });
    return;
  }
  beginRoleSwap(next);
}

function beginRoleSwap(next) {
  pendingRoleSwap = null;
  history.replaceState(null, '', `${languagePrefix}/challenge?role=swap`);
  saveCreatorDraft(next);
  setState(next);
}

async function loadRoom() {
  setState({ loading: true, error: '' });
  try {
    rememberShareArrival();
    const response = await fetch(`/api/challenge/rooms/${roomCode}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'room-not-found');
    sendShareFunnel('arrived', currentLocale, roomCode);
    setState({ loading: false, room: data.room, cards: data.room.cards, mode: 'join' });
    if (!state.participantToken) return;
    const resultResponse = await fetch(`/api/challenge/rooms/${roomCode}/result`, {
      headers: { 'x-challenge-participant-token': state.participantToken },
    });
    if (resultResponse.ok) {
      const result = await resultResponse.json();
      // 2026-11-21 (Codex review #14): a restored result shows the answer review open, as right after finishing.
      setState({ result, ranking: result.board || [], mode: 'result', resultDetailsOpen: true });
      return;
    }
    const resumeResponse = await fetch(`/api/challenge/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-challenge-participant-token': state.participantToken,
      },
      body: '{}',
    });
    if (!resumeResponse.ok) return;
    const resumeData = await resumeResponse.json();
    if (!resumeData.participant.boardAutomatic) {
      setState({ participantName: resumeData.participant.name, mode: 'join' });
      return;
    }
    const draft = participantDraft(roomCode);
    const answerCount = Math.min(
      Math.max(Number(resumeData.participant.answerCount) || 0, 0),
      state.room.cards.length - 1,
    );
    setState({
      participantName: resumeData.participant.name,
      answers: draft?.answers || [],
      questionIndex: answerCount,
      answerPending: false,
      mode: 'participant-answer',
    });
  } catch (error) {
    setState({ loading: false, mode: 'error', error: error.message });
  }
}

async function loadManageRoom() {
  if (!state.roomCode || !state.manageToken) {
    return setState({ loading: false, mode: 'error', error: 'manage-forbidden' });
  }
  setState({ loading: true, error: '' });
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/manage`, {
      headers: { 'x-challenge-manage-token': state.manageToken },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'manage-forbidden');
    saveManageRoom(state.roomCode, state.manageToken, data.room.creatorName);
    setState({
      loading: false,
      room: data.room,
      cards: data.room.cards,
      participants: data.participants || [],
      ranking: data.board || [],
      mode: 'manage',
    });
  } catch (error) {
    setState({ loading: false, mode: 'error', error: error.message });
  }
}

async function loadRanking() {
  if (!state.roomCode) return setState({ loading: false, mode: 'error', error: 'room-not-found' });
  setState({ loading: true, error: '' });
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/ranking`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'room-not-found');
    setState({
      loading: false,
      room: data.room,
      ranking: data.participants || [],
      mode: 'ranking',
    });
  } catch (error) {
    setState({ loading: false, mode: 'error', error: error.message });
  }
}

async function loadLibrary() {
  setState({ loading: true, error: '' });
  try {
    const response = await fetch('/api/challenge/library');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'library-failed');
    setState({ loading: false, library: data.questions || [], mode: 'library' });
  } catch (error) {
    setState({ loading: false, library: [], mode: 'library', error: error.message });
  }
}

async function loadResult(token = state.participantToken) {
  stopResultFeedbackSequence();
  const response = await fetch(`/api/challenge/rooms/${state.roomCode}/result`, {
    headers: { 'x-challenge-participant-token': token },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'result-failed');
  sendShareFunnel('completed', currentLocale, state.roomCode);
  trackAnalyticsEvent('game_result', {
    game_type: 'challenge',
    play_mode: 'async',
    player_role: 'participant',
    question_count: Array.isArray(data.answers) ? data.answers.length : QUESTION_COUNT,
    score: Number(data.score) || 0,
  });
  setState({
    loading: false,
    answerPending: false,
    result: data,
    resultShareIncludeScore: false,
    resultDetailsOpen: true,
    ranking: data.board || [],
    resultImageUrl: '',
    resultStoryUrl: '',
    resultImageBusy: false,
    resultImageError: '',
    mode: 'result',
  });
}

function loadResultImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function resultRoundRect(context, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.arcTo(x + width, y, x + width, y + height, safeRadius);
  context.arcTo(x + width, y + height, x, y + height, safeRadius);
  context.arcTo(x, y + height, x, y, safeRadius);
  context.arcTo(x, y, x + width, y, safeRadius);
  context.closePath();
}

function splitResultText(text, maxLength = 18, maxLines = 3) {
  const value = translateText(String(text || ''));
  if (!value) return [];
  if (!['ja', 'en'].includes(currentLocale)) return wrapLocalizedText(value, currentLocale, maxLines);
  const lines = [];
  value.split('\n').forEach((paragraph) => {
    const graphemes = typeof Intl.Segmenter === 'function'
      ? [...new Intl.Segmenter(currentLocale, { granularity: 'grapheme' }).segment(paragraph)].map((part) => part.segment)
      : Array.from(paragraph);
    const length = currentLocale === 'ja' || currentLocale === 'en' ? maxLength : Math.max(maxLength, Math.ceil(graphemes.length / maxLines));
    for (let index = 0; index < graphemes.length; index += length) {
      lines.push(graphemes.slice(index, index + length).join(''));
    }
  });
  return lines.slice(0, maxLines);
}

function wrapEnglishLines(context, text, maxWidth, maxLines) {
  const lines = [];
  String(text || '').split('\n').forEach((paragraph) => {
    let line = '';
    paragraph.split(/\s+/).filter(Boolean).forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    });
    if (line) lines.push(line);
  });
  return lines.slice(0, maxLines);
}

function drawResultLines(context, lines, x, y, lineHeight, maxWidth) {
  lines.forEach((line, index) => maxWidth === undefined
    ? context.fillText(line, x, y + index * lineHeight)
    : context.fillText(line, x, y + index * lineHeight, maxWidth));
}

async function createChallengeResultCanvas(result) {
  await document.fonts?.ready?.catch(() => {});
  // 2026-11-21 (Codex review #5): the QR on the result image opens this quiz's public join URL
  // (never the management URL), so people who see the image can try the same questions.
  // 2026-11-23（本人の指示）：結果の画像の QR から来た人も数えられるように印を付ける
  const joinUrl = `${location.origin}${languagePrefix}/challenge?room=${encodeURIComponent(result.code || '')}&utm_source=share&utm_medium=qr&utm_campaign=result_image`;
  const roomQr = async () => {
    if (!result.code) return loadResultImage(RESULT_QR_IMAGE_SRC);
    try {
      const qr = document.createElement('canvas');
      const QRCode = await loadQRCode();
      await QRCode.toCanvas(qr, joinUrl, { width: 184, margin: 1, errorCorrectionLevel: 'M' });
      return qr;
    } catch { return loadResultImage(RESULT_QR_IMAGE_SRC); }
  };
  const [girlImage, qrImage] = await Promise.all([
    loadResultImage(RESULT_GIRL_IMAGE_SRC),
    roomQr(),
  ]);
  const tier = localizedResultTier(result);
  const participantName = String(result.participant?.name || (isEnglish ? 'Player' : '回答者'));
  const creatorName = String(result.creatorName || (isEnglish ? 'Creator' : '出題者'));
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  protectUserCopy([participantName, creatorName]);
  const context = currentLocale === 'ja' || currentLocale === 'en' ? canvas.getContext('2d')
    : localizedCanvasContext(canvas.getContext('2d'), translateText, document.documentElement.dir);

  context.fillStyle = '#ec4683';
  if (tier.perfect) {
    const gold = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gold.addColorStop(0, '#fff3a8');
    gold.addColorStop(0.45, '#f7b500');
    gold.addColorStop(1, '#b8860b');
    context.fillStyle = gold;
  }
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = '#191919';
  resultRoundRect(context, 68, 50, 944, 1250, 42);
  context.fill();

  context.fillStyle = '#ffffff';
  resultRoundRect(context, 88, 70, 904, 1210, 34);
  context.fill();

  context.fillStyle = '#191919';
  resultRoundRect(context, 88, 70, 904, 132, 34);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = '900 22px "Noto Sans JP", sans-serif';
  context.textAlign = 'left';
  context.fillText(isEnglish ? 'KNOW ME QUIZ' : 'わたし理解度診断', 132, 112);
  context.font = '700 25px "Noto Sans JP", sans-serif';
  context.fillText(isEnglish ? `How well do you know ${creatorName}?` : '私のこと、ちゃんと分かってるよね？', 132, 151);
  context.font = '700 19px "Noto Sans JP", sans-serif';
  context.fillStyle = '#ffe26b';
  context.fillText(numberedCopy(isEnglish ? '10 questions made for conversation.' : '当てるより、話すための10問。', result.answers.length), 132, 184);

  context.fillStyle = tier.tagBg;
  resultRoundRect(context, 760, 92, 176, 50, 25);
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 4;
  resultRoundRect(context, 760, 92, 176, 50, 25);
  context.stroke();
  context.fillStyle = tier.tagColor;
  context.font = '900 21px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  context.fillText(tier.tag, 848, 125);

  context.fillStyle = '#fff8f1';
  resultRoundRect(context, 140, 248, 800, 344, 30);
  context.fill();
  context.strokeStyle = tier.perfect ? '#d4a017' : '#ec4683';
  context.setLineDash([18, 16]);
  context.lineWidth = 6;
  resultRoundRect(context, 140, 248, 800, 344, 30);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = tier.perfect ? '#a87400' : '#ec4683';
  context.font = '700 31px "Noto Sans JP", sans-serif';
  context.textAlign = 'left';
  const scoreLabelLines = isEnglish
    ? [`${participantName} on`, `${creatorName}’s quiz`]
    : [`${participantName}さんの`, `${creatorName}さん理解度`];
  drawResultLines(context, scoreLabelLines, 202, 326, 42, 420);

  context.shadowColor = '#191919';
  context.shadowOffsetX = 8;
  context.shadowOffsetY = 8;
  context.font = '900 116px "Noto Sans JP", sans-serif';
  context.fillText(`${result.score}/${result.answers.length}`, 202, 500);
  context.shadowOffsetX = 0;
  context.shadowOffsetY = 0;

  context.fillStyle = '#ffe36f';
  resultRoundRect(context, 210, 514, 148, 50, 25);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 4;
  resultRoundRect(context, 210, 514, 148, 50, 25);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 24px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  context.fillText(isEnglish ? 'CORRECT' : '問正解', 284, 547);

  context.fillStyle = '#55c9dd';
  context.globalAlpha = 0.18;
  context.beginPath();
  context.arc(764, 418, 128, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  if (girlImage) {
    context.save();
    context.shadowColor = 'rgba(0,0,0,.18)';
    context.shadowBlur = 18;
    context.shadowOffsetY = 10;
    context.drawImage(girlImage, 642, 286, 238, 284);
    context.restore();
  }

  context.fillStyle = '#191919';
  resultRoundRect(context, 408, 628, 264, 46, 23);
  context.fill();
  context.fillStyle = '#ffe36f';
  context.font = '900 25px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  context.fillText(isEnglish ? 'YOUR TITLE' : '今日の称号', 540, 660);

  context.fillStyle = tier.perfect ? '#a87400' : '#ec4683';
  // English titles wrap between words (e.g. "King of <long name>"), not mid-word.
  context.font = '900 54px "Noto Sans JP", sans-serif';
  let titleLines = currentLocale === 'en' ? wrapEnglishLines(context, tier.title, 760, 2) : splitResultText(tier.title, 11, 2);
  if (currentLocale === 'en' && titleLines.length > 1) {
    context.font = '900 46px "Noto Sans JP", sans-serif';
    titleLines = wrapEnglishLines(context, tier.title, 760, 2);
  }
  context.font = `900 ${titleLines.length > 1 ? 46 : 54}px "Noto Sans JP", sans-serif`;
  drawResultLines(context, titleLines, 540, 740, 58, !['ja', 'en'].includes(currentLocale) ? 760 : undefined);

  context.fillStyle = '#ffffff';
  resultRoundRect(context, 150, 816, 780, 248, 26);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 6;
  resultRoundRect(context, 150, 816, 780, 248, 26);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 31px "Noto Sans JP", sans-serif';
  const messageLines = currentLocale === 'en' ? wrapEnglishLines(context, tier.message, 720, 4) : splitResultText(tier.message, 20, 4);
  drawResultLines(context, messageLines, 540, 878, 47, !['ja', 'en'].includes(currentLocale) ? 730 : undefined);

  context.fillStyle = '#ffe36f';
  resultRoundRect(context, 156, 1094, 768, 132, 26);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 5;
  resultRoundRect(context, 156, 1094, 768, 132, 26);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 28px "Noto Sans JP", sans-serif';
  // 2026-11-22（Gemini 見直し22）：結果の画像を見た友達に、QR から同じクイズに挑戦できると伝える
  context.fillText(resultQrCta(currentLocale), 448, 1134, 300);
  context.fillStyle = '#d63a75';
  context.font = '900 22px "Noto Sans JP", sans-serif';
  context.fillText(isEnglish ? 'Which answers matched?' : 'どこが当たった？', 448, 1168);
  context.fillStyle = '#191919';
  context.font = '700 22px "Noto Sans JP", sans-serif';
  context.fillText(`streetboardgame.com  /  ${shareHashtag(currentLocale)}`, 448, 1202);
  if (qrImage) {
    context.fillStyle = '#ffffff';
    resultRoundRect(context, 776, 1106, 108, 108, 18);
    context.fill();
    context.drawImage(qrImage, 784, 1114, 92, 92);
  }

  return canvas;
}

async function prepareResultImage() {
  if (!state.result || state.resultImageBusy || state.resultImageUrl) return;
  const result = state.result;
  state.resultImageBusy = true;
  try {
    const canvas = await createChallengeResultCanvas(result);
    if (state.result !== result || state.mode !== 'result') return;
    const imageUrl = canvas.toDataURL('image/png');
    let storyUrl = '';
    try { storyUrl = createStoryCanvas(canvas, { locale: currentLocale, direction: document.documentElement.dir || 'ltr', background: isPerfectResult(state.result) ? 'gold' : '#ec4683', crop: { x: 68, y: 50, width: 944, height: 1250, radius: 42 } }).toDataURL('image/png'); } catch { /* optional */ }
    trackDailyResultAction('result_image_ready');
    setState({
      resultImageUrl: imageUrl,
      resultStoryUrl: storyUrl,
      resultImageBusy: false,
      resultImageError: '',
    });
  } catch (error) {
    if (state.result !== result || state.mode !== 'result') return;
    setState({
      resultImageBusy: false,
      resultImageError: '結果画像を作成できませんでした。ページを再読み込みしてください。',
    });
  }
}

function resultSharePayload() {
  return {
    src: state.resultImageUrl,
    filename: 'watachan-challenge-score.png',
    storySrc: state.resultStoryUrl,
    storyFilename: 'watachan-challenge-score-story.png',
    title: translateText(isEnglish ? 'Know Me Quiz | Score result card' : 'わたし理解度診断｜点数入り結果カード'),
    // 2026-11-21 (Codex review #5): the story text also carries the join URL (for the link sticker).
    text: resultShareText(), caption: resultShareText(),
    url: `${location.origin}${languagePrefix}/challenge?room=${state.result.code}`,
    campaign: 'result',
  };
}

// Perfect score: gold card + confetti + fanfare, then a share popup a few seconds later.
const PERFECT_POPUP_DELAY_MS = 3500;
let celebratedResult = null;
let perfectPopupTimer = 0;
let closePerfectPopup = () => {};

function celebratePerfectResult() {
  const shown = state.result;
  launchConfetti(document);
  playFanfare(window);
  clearTimeout(perfectPopupTimer);
  perfectPopupTimer = setTimeout(() => {
    if (state.mode !== 'result' || state.result !== shown) return;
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

function saveCurrentProgress(patch) {
  if (state.mode === 'creator-answer' || state.mode === 'creator-edit') {
    saveCreatorDraft({ ...state, ...patch });
  } else if (state.mode === 'participant-answer') {
    saveParticipantDraft({ ...state, ...patch });
  }
}

function saveCreatorDraft(value) {
  const saved = writeStorage(CREATOR_DRAFT_KEY, {
    creatorName: value.creatorName,
    cards: value.cards,
    answers: value.answers,
    questionIndex: value.questionIndex,
    questionSubmissionConsent: value.questionSubmissionConsent !== false,
    updatedAt: Date.now(),
  });
  // 2026-12-03 (Astra #1-6): when the device cannot keep the draft (storage full or blocked), say so instead of moving on silently.
  // The answers stay on screen; the message (already translated for every locale) asks the player to keep this tab open.
  showDraftSaveWarning(!saved);
  return saved;
}

function showDraftSaveWarning(on) {
  let note = document.getElementById('draft-save-warning');
  if (!on) { note?.remove(); return; }
  if (!note) {
    note = document.createElement('p');
    note.id = 'draft-save-warning';
    note.setAttribute('role', 'status');
    Object.assign(note.style, { position: 'fixed', left: '12px', right: '12px', bottom: '12px', zIndex: '50', margin: '0', padding: '10px 14px', borderRadius: '10px', background: '#fff4e5', color: '#7a3e00', border: '1px solid #f0c48a', fontSize: '14px', textAlign: 'center' });
    document.body.append(note);
  }
  note.textContent = translateText('この端末に保存できませんでした。このタブは閉じずに開いたままにしてください。');
}

function creatorDraft() {
  const draft = readStorage(CREATOR_DRAFT_KEY);
  return draft && typeof draft.creatorName === 'string'
    && Array.isArray(draft.cards) && validQuizLength(draft.cards.length)
    && Array.isArray(draft.answers)
    ? draft
    : null;
}

function saveParticipantDraft(value) {
  if (!state.roomCode) return;
  writeStorage(participantDraftKey(state.roomCode), {
    participantName: value.participantName || state.participantName,
    answers: value.answers || [],
    questionIndex: Number(value.questionIndex) || 0,
    updatedAt: Date.now(),
  });
}

function participantDraft(code) {
  const draft = readStorage(participantDraftKey(code));
  return draft && Array.isArray(draft.answers) ? draft : null;
}

function participantDraftKey(code) {
  return `watachan-challenge-participant-draft:${code}:v1`;
}

function participantToken(code) {
  for (const storageName of ['localStorage', 'sessionStorage']) {
    try {
      const token = window[storageName].getItem(`watachan-challenge-token:${code}`);
      if (token) return token;
    } catch {
      // Access to one storage area must not prevent trying the other.
    }
  }
  return '';
}

function saveParticipantToken(code, token) {
  for (const storageName of ['localStorage', 'sessionStorage']) {
    try {
      window[storageName].setItem(`watachan-challenge-token:${code}`, token);
    } catch {
      // The active game keeps its token in state even if neither store works.
    }
  }
}

// 2026-12-03 (Astra #1-5): keep every manage token until it expires (30 days, as the screen says), up to 50 on this device.
// Only the list of recent quizzes shows the newest 5, so saving a 6th quiz no longer drops the first quiz's manage access.
// 2026-12-03 (Astra #2-5): "see this board later". Only when the person presses the button, this device keeps the
// board's room code (no answers, no tokens) for 30 days; the start screen lists them, and "stop saving" removes one.
const BOARD_LATER_KEY = 'watachan-board-later:v1';
const BOARD_LATER_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const BOARD_LATER_MAX = 10;
function boardLaterItems() {
  const value = readStorage(BOARD_LATER_KEY);
  const now = Date.now();
  return Array.isArray(value)
    ? value.filter((item) => item && /^[A-Z2-9]{8}$/.test(item.code) && Number(item.savedAt) > 0 && now - Number(item.savedAt) <= BOARD_LATER_KEEP_MS)
    : [];
}
function saveBoardLater(code) {
  if (!/^[A-Z2-9]{8}$/.test(code || '')) return;
  const next = [{ code, creatorName: String(state.room?.creatorName || '').slice(0, 12), savedAt: Date.now() },
    ...boardLaterItems().filter((item) => item.code !== code)].slice(0, BOARD_LATER_MAX);
  const saved = writeStorage(BOARD_LATER_KEY, next);
  setState({ boardLaterSaved: saved ? code : '', boardLaterFailed: !saved });
}
function forgetBoardLater(code) {
  writeStorage(BOARD_LATER_KEY, boardLaterItems().filter((item) => item.code !== code));
  setState({ boardLaterSaved: '', boardLaterFailed: false });
}
function boardLaterView(code) {
  const saved = boardLaterItems().some((item) => item.code === code);
  return `<section class="challenge-panel" data-testid="board-later">
    ${saved
      ? `<p class="challenge-note" role="status">${escapeHtml(translateText('この端末に30日間保存しました。はじめの画面からこのボードを開けます。'))}</p>
         <button class="challenge-secondary" data-action="forget-board-later" data-room="${escapeHtml(code)}">${escapeHtml(translateText('保存をやめる'))}</button>`
      : `<button class="challenge-secondary" data-action="save-board-later" data-room="${escapeHtml(code)}">${escapeHtml(translateText('このボードをあとで見る'))}</button>
         <p class="challenge-note">${escapeHtml(translateText('みんなで使う端末では保存しないでください。'))}</p>
         ${state.boardLaterFailed ? `<p class="challenge-error" role="alert">${escapeHtml(translateText('この端末に保存できませんでした。このタブは閉じずに開いたままにしてください。'))}</p>` : ''}`}
  </section>`;
}
function boardLaterListView() {
  const items = boardLaterItems().slice(0, 5);
  if (!items.length) return '';
  return `<details class="challenge-panel challenge-manage-history" data-testid="board-later-list"><summary>${escapeHtml(translateText('あとで見るボード'))}</summary><ul>${items.map((item) => `<li><a href="${languagePrefix}/challenge/ranking?room=${encodeURIComponent(item.code)}"><span data-user-copy>${escapeHtml(item.creatorName || '')}</span> <small>${escapeHtml(new Date(Number(item.savedAt)).toLocaleDateString(document.documentElement.lang || 'ja', { month: 'numeric', day: 'numeric' }))}</small></a></li>`).join('')}</ul></details>`;
}

const MANAGE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const MANAGE_KEEP_MAX = 50;
function saveManageRoom(code, token, creatorName) {
  const next = [
    { code, token, creatorName, updatedAt: Date.now() },
    ...manageHistory().filter((item) => item.code !== code),
  ].slice(0, MANAGE_KEEP_MAX);
  return writeStorage(MANAGE_HISTORY_KEY, next);
}

function saveRecentChallenge() {
  if (!state.roomCode || !state.manageToken || !state.room) return;
  // 2026-11-21 (Codex review #7): only report success when the device actually kept it.
  const saved = saveManageRoom(state.roomCode, state.manageToken, state.room.creatorName);
  state.recentChallengeSave = { code: state.roomCode, saved };
  paintRecentChallengeSave();
}

function paintRecentChallengeSave() {
  if (state.recentChallengeSave?.code !== state.roomCode) return;
  const { saved } = state.recentChallengeSave;
  const message = document.querySelector('[data-testid="recent-challenge-save-message"]');
  const button = document.querySelector('[data-action="save-recent-challenge"]');
  if (!saved) {
    if (message) message.textContent = translateText('この端末に保存できませんでした。このタブは閉じずに開いたままにしてください。');
    return;
  }
  if (message) {
    message.textContent = isEnglish
      ? 'Saved to recent quizzes on this device.'
      : 'この端末の「最近作った診断」に保存しました。';
  }
  if (button) {
    button.textContent = isEnglish ? 'Saved to recent quizzes' : '最近作った診断に保存済み';
    button.disabled = true;
  }
}

function manageHistory() {
  const value = readStorage(MANAGE_HISTORY_KEY);
  const now = Date.now();
  return Array.isArray(value)
    ? value.filter((item) => /^[A-Z2-9]{8}$/.test(item.code) && /^[a-f0-9]{48}$/i.test(item.token) && !(Number(item.updatedAt) > 0 && now - Number(item.updatedAt) > MANAGE_KEEP_MS))
    : [];
}

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch (error) {
    return null;
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Draft cleanup must not turn a successful server action into a UI error.
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    // 保存容量不足でもゲーム進行は継続する。呼び出し元が知らせられるように失敗を返す。
    return false;
  }
}

function challengeUrl(code) {
  return `${location.origin}${languagePrefix}/challenge?room=${code}&share=${CHALLENGE_SHARE_VERSION}`;
}

function manageUrl(code) {
  return `${languagePrefix}/challenge/manage?room=${code}`;
}

function replaceManageUrl(code, token) {
  if (typeof window.__WATACHAN_REPLACE_MANAGE_URL__ === 'function'
    && window.__WATACHAN_REPLACE_MANAGE_URL__(code, token, manageUrl(code))) return;
  const nextState = { ...(history.state || {}), [MANAGE_STATE_KEY]: { code, token } };
  history.replaceState(nextState, '', manageUrl(code));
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

async function bootChallenge() {
  // The ordinary start screen does not need catalog data to paint. Keep its
  // actions disabled until reviewed questions arrive, without replacing any
  // name the visitor types while the request is pending.
  const earlyStartScreen = state.mode === 'create' && !preferredCardId && !preferredPackSlug;
  // Static pack artwork/copy need not wait for the reviewed question catalog.
  // Do not expose bundled question details before current review status arrives.
  if (state.mode === 'library') render();
  if (earlyStartScreen) {
    render();
    app.querySelectorAll('button[data-action]').forEach((button) => { button.disabled = true; });
  }
  // 2026-11-21 (Codex review #11): invitation, board and management screens use the room's own
  // questions, so they start at once; the reviewed catalog keeps loading in the background.
  // (Codex review #16): if the review status cannot be read, never fall back to the bundled cards.
  const catalogLoad = loadManagedQuestionCards(allCards, 'challenge', isEnglish ? 'en' : 'ja', { strict: true })
    .then((cards) => { allCards = cards; questionCatalogReady = true; return true; })
    .catch(() => false);
  if (['join', 'ranking', 'manage'].includes(state.mode)) {
    startChallengeMode();
    return;
  }
  if (!(await catalogLoad)) {
    setState({ error: 'question-catalog-unavailable' });
    app.querySelectorAll('button[data-action]').forEach((button) => { button.disabled = true; });
    // 2026-11-22（Gemini 見直し32）：押せるボタンが1つもない状態にしない
    const alertBox = app.querySelector('.challenge-error');
    if (alertBox && !app.querySelector('[data-reload-page]')) {
      const reload = document.createElement('button');
      reload.type = 'button'; reload.className = 'challenge-secondary'; reload.dataset.reloadPage = '';
      reload.textContent = '↻ ' + translateText('再読み込み');
      reload.addEventListener('click', () => location.reload());
      alertBox.after(reload);
    }
    return;
  }
  if (earlyStartScreen) {
    app.querySelectorAll('button[data-action]').forEach((button) => { button.disabled = false; });
    return;
  }
  if (quickStart && state.mode === 'creator-edit') {
    state.cards = pickChallengeCards(allCards, QUESTION_COUNT).map(toCreatorDraftCard);
  }
  startChallengeMode();
}

function startChallengeMode() {
  if (state.mode === 'library') {
  setScreenTitle('10-question packs | How well do you know me?', '人気の10問パック｜わたし理解度診断｜私のこと、ちゃんと分かってるよね？');
  render();
  scheduleLibraryTrends();
  } else if (state.mode === 'ranking') {
  setScreenTitle('Understanding Board | How well do you know me?', '理解度ボード｜わたし理解度診断｜私のこと、ちゃんと分かってるよね？');
  loadRanking();
  } else if (state.mode === 'manage') {
  setScreenTitle('Manage responses | How well do you know me?', '主催者用回答管理｜わたし理解度診断｜私のこと、ちゃんと分かってるよね？');
  loadManageRoom();
  } else if (state.mode === 'join') {
  loadRoom();
  } else {
  render();
  }
}

localizeDom(document);
bootChallenge();
