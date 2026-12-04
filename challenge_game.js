// クイズの画面（/challenge）の入口。ここには一番外側の定数・変数・状態（state）・起動・描画の入口（render・setState）を置き、
// 画面・操作・保存・文言の読み出し・計測などの関数は src/challenge-game/ に分けている（作り直し W2・2026-12-04。分け方は docs/refactor/wata-split.md）。
// 一番外側の「関数でない文」は、起動の順番を変えないよう、ここで前と同じ並びのまま動かす。
// 「import './…';」だけの行は、ここで使う名前がなくなった部品を、前と同じ順番で読み込むために残している（束の中の並びを変えない）。
import './src/i18n/qr-cta-copy.js';
import { autoSavePersonalQuestion, submissionEligibleCards, publicQuizCards } from './src/questions/personal-library.js';
import './src/i18n/personal-question-copy.js';
import './src/i18n/personal-question-history-copy.js';
import './src/i18n/personal-question-batch-copy.js';
import './src/i18n/personal-question-autosave-copy.js';
import { validQuizLength, answeredQuestionCount, completedCreatorQuiz, answerGapBeforeLater } from './src/challenge/length.js';
import './src/i18n/challenge-board-copy.js';
import './src/i18n/challenge-copy.js';
import './src/i18n/challenge-result-copy.js';
import './src/i18n/challenge-completion-copy.js';
import './src/i18n/challenge-start-copy.js';
import { participantAnswerOwnerText } from './src/i18n/challenge-participant-copy.js';
import './src/challenge/packs.js';
import './src/challenge/examples.js';
import { bindResultShare } from './src/platform/resultShare.js';
import { isPerfectResult } from './src/challenge/perfect.js';
import { challengeInvitePayload, createChallengeInviteCanvas } from './src/platform/inviteShare.js';
import { createStoryCanvas } from './src/platform/storyImage.js';
import { mergeChallengeCards, pickChallengeCards } from './src/challenge/data.js';
import { questionPackBySlug, questionPackCards } from './src/challenge/packs.js';
import {
  changedQuestionCandidates,
  loadManagedQuestionCards,
  hiddenQuestionIdSet,
  recordQuestionSelectionEvent,
  reportManagedQuestion,
  submitQuestionCandidates,
} from './src/questions/catalog.js';
import './src/questions/trends.js';
import './src/questions/safety.js';
import {
  copyText,
} from './src/platform/share.js';
import { createQuizFeedbackSoundPlayer } from './src/platform/quizFeedbackSound.js';
import './src/challenge/question-card.js';
import { updateAdHost } from './src/ads/adsense.js';
import './src/ads/placement-policy.js';
import { editedQuestionValue } from './src/i18n/display-copy.js';
import './src/challenge/insights.js';
import './src/challenge/result.js';
import { isEnglish, localizeDom, languagePrefix, currentLocale, translateText, protectUserCopy, localizedAlert, localizedConfirm } from './src/i18n/runtime.js';
import { stripLocalePrefix } from './src/i18n/locales.js';
import { collectProtectedUserCopy } from './src/i18n/canvas-copy.js';
import { trackAnalyticsEvent, trackGamePlay } from './src/analytics/events.js';
import './src/analytics/client-daily-actions.js';
import { rememberShareArrival, sendShareFunnel } from './src/analytics/client-share-funnel.js';
import './src/analytics/client-share-actions.js';
import './src/platform/qr-loader.js';
import { saveCurrentProgress, saveCreatorDraft, creatorDraft, saveParticipantDraft, participantDraft, participantDraftKey, participantToken, saveParticipantToken, saveBoardLater, forgetBoardLater, saveManageRoom, saveRecentChallenge, paintRecentChallengeSave, manageHistory, removeStorage, replaceManageUrl } from './src/challenge-game/storage.js';
import { setScreenTitle } from './src/challenge-game/copy.js';
import { trackChallengeShare, currentAdCandidate, trackDailyResultAction, trackShareButtonPress, scheduleDailyReportView, trackCurrentCreatorQuestionShown } from './src/challenge-game/analytics.js';
import { loadResultImage, prepareResultImage, resultSharePayload } from './src/challenge-game/result-image.js';
import { loadingView, showNameRequired, errorView } from './src/challenge-game/views/common.js';
import { creatorEditView, createStartView } from './src/challenge-game/views/create.js';
import { personalStorage, bindPersonalLibrary } from './src/challenge-game/views/personal.js';
import { questionView } from './src/challenge-game/views/question.js';
import { manageView } from './src/challenge-game/views/manage.js';
import { joinView } from './src/challenge-game/views/join.js';
import { resultView, stopResultFeedbackSequence, startResultFeedbackSequence, celebratePerfectResult, stopPerfectCelebration } from './src/challenge-game/views/result.js';
import { refreshBoard, rankingView } from './src/challenge-game/views/board.js';
import { libraryView, scheduleLibraryTrends } from './src/challenge-game/views/library.js';

export { COLORS, COLOR_NAMES, QUESTION_COUNT, CHALLENGE_SHARE_VERSION, CREATOR_DRAFT_KEY, MANAGE_HISTORY_KEY, MANAGE_STATE_KEY, RESULT_GIRL_IMAGE_SRC, RESULT_QR_IMAGE_SRC, app, allCards, roomCode, preferredCardId, preferredPackSlug, state, questionCatalogReady, invitationImage, invitationKey, dailyResultAttempt, setState, captureCreatorConsent, autoSaveCreatorEdit, MANAGE_KEEP_MS };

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
let questionCatalogReady = false;
let invitationImage = { key: '', src: '', busy: false, error: false };
function invitationKey() { return state.room ? JSON.stringify([currentLocale, state.room.code, state.room.creatorName]) : ''; }

let dailyResultAttempt = 0;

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

let celebratedResult = null;

// MANAGE_KEEP_MS は前と同じこの場所に置く。起動の途中（上の savedManageToken）で manageHistory が呼ばれるとき、
// 束の中ではまだ値が入っていない（undefined）ので、起動時は30日の期限で消さずに読む。移すとこの動きが変わるので動かさない。
const MANAGE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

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
