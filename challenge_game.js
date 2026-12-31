// クイズの画面（/challenge）の入口。ここには一番外側の定数・変数・状態（state）・起動・描画の入口（render・setState）を置き、
// 画面・操作・保存・文言の読み出し・計測などの関数は src/challenge-game/ に分けている（作り直し W2・2026-12-04。分け方は docs/refactor/wata-split.md）。
// 一番外側の「関数でない文」は、起動の順番を変えないよう、ここで前と同じ並びのまま動かす。
// 「import './…';」だけの行は、ここで使う名前がなくなった部品を、前と同じ順番で読み込むために残している（束の中の並びを変えない）。
import './src/i18n/qr-cta-copy.js';
import './src/questions/personal-library.js';
import './src/i18n/personal-question-copy.js';
import './src/i18n/personal-question-history-copy.js';
import './src/i18n/personal-question-batch-copy.js';
import './src/i18n/personal-question-autosave-copy.js';
import { MAX_QUIZ_QUESTIONS, AUTOMATIC_BOARD_POLICY } from './src/challenge/contract.js'; // 2026-12-04（Astra 見直し18）：length.js もここで読まれる（並びは前と同じ）
import { cleanPlayerName } from './src/challenge/name.js';
import './src/i18n/challenge-board-copy.js';
import './src/i18n/challenge-copy.js';
import './src/i18n/challenge-result-copy.js';
import './src/i18n/challenge-completion-copy.js';
import './src/i18n/challenge-start-copy.js';
import { participantAnswerOwnerText } from './src/i18n/challenge-participant-copy.js';
import './src/challenge/packs.js';
import './src/challenge/examples.js';
import './src/platform/resultShare.js';
import { isPerfectResult } from './src/challenge/perfect.js';
import './src/platform/inviteShare.js';
import './src/platform/storyImage.js';
import { mergeChallengeCards, pickChallengeCards } from './src/challenge/data.js';
import {
  loadManagedQuestionCards,
  reportManagedQuestion,
} from './src/questions/catalog.js';
import './src/questions/trends.js';
import './src/questions/safety.js';
import './src/platform/share.js';
import { createQuizFeedbackSoundPlayer } from './src/platform/quizFeedbackSound.js';
import './src/challenge/question-card.js';
import { updateAdHost } from './src/ads/adsense.js';
import './src/ads/placement-policy.js';
import './src/i18n/display-copy.js';
import './src/challenge/insights.js';
import './src/challenge/result.js';
import { isEnglish, localizeDom, currentLocale, translateText, protectUserCopy, hasTranslation, localizedAlert } from './src/i18n/runtime.js';
import { questionReportCopy } from './src/i18n/question-report-copy.js';
import { catalogLanguagesFor } from './src/questions/question-language.js';
import { stripLocalePrefix, SEARCH_INDEXED_LOCALES } from './src/i18n/locales.js';
import { collectProtectedUserCopy } from './src/i18n/canvas-copy.js';
import './src/analytics/events.js';
import './src/analytics/client-daily-actions.js';
import './src/analytics/client-share-funnel.js';
import './src/analytics/client-share-actions.js';
import './src/platform/qr-loader.js';
import { creatorDraft, draftHasWork, saveCreatorDraft, watchBrowserBack, participantToken, paintRecentChallengeSave, manageHistory, replaceManageUrl } from './src/challenge-game/storage.js';
import { showNewAnswers } from './src/platform/new-answers.js';
import { setScreenTitle } from './src/challenge-game/copy.js';
import { currentAdCandidate, scheduleDailyReportView, scheduleNextQuizSeen, trackCurrentCreatorQuestionShown } from './src/challenge-game/analytics.js';
import { prepareResultImage } from './src/challenge-game/result-image.js';
import { loadingView, errorView } from './src/challenge-game/views/common.js';
import { creatorEditView, createStartView } from './src/challenge-game/views/create.js';
import './src/challenge-game/views/personal.js';
import { questionView } from './src/challenge-game/views/question.js';
import { manageView } from './src/challenge-game/views/manage.js';
import { joinView } from './src/challenge-game/views/join.js';
import { resultView, stopResultFeedbackSequence, startResultFeedbackSequence, shownResultKey, celebratePerfectResult, stopPerfectCelebration } from './src/challenge-game/views/result.js';
import { rankingView } from './src/challenge-game/views/board.js';
import { libraryView, scheduleLibraryTrends } from './src/challenge-game/views/library.js';
import { bindEvents } from './src/challenge-game/events.js';
import { skipCreatorQuestion, toCreatorDraftCard } from './src/challenge-game/actions/creator.js';
import './src/challenge-game/actions/participant.js';
import { invitationImage, invitationKey, prepareInvitationImage } from './src/challenge-game/actions/share.js';
import { loadRoom, loadManageRoom, loadRanking } from './src/challenge-game/actions/load.js';

export { COLORS, COLOR_NAMES, PARTICIPANTS_STEP, QUESTION_COUNT, AUTOMATIC_BOARD_POLICY, CHALLENGE_SHARE_VERSION, CREATOR_DRAFT_KEY, MANAGE_HISTORY_KEY, MANAGE_STATE_KEY, RESULT_GIRL_IMAGE_SRC, RESULT_QR_IMAGE_SRC, quizFeedbackSoundPlayer, app, allCards, roomCode, preferredCardId, preferredPackSlug, state, questionCatalogReady, questionShownAt, setState, render, reportQuestion };

const COLORS = ['#77bb62', '#3f78bd', '#f5c83b', '#d3313b', '#ef8730'];
const COLOR_NAMES = ['緑', '青', '黄', '赤', '橙'];
// 2026-12-04（Astra 見直し18）：問題数の上限と自動掲載の方式は、サーバーと同じ src/challenge/contract.js から読む（値は同じ）
const QUESTION_COUNT = MAX_QUIZ_QUESTIONS;
const PARTICIPANTS_STEP = 100; // 作った人の画面で、参加者の回答を一度に出す人数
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
// 2026-12-22：1問も答えていない下書きは、置きかえてよいのでそのまま作り始める。
const quickStartHasDraft = Boolean(quickStart && draftHasWork(creatorDraft()));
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
  // 2026-12-05（F1 Codex 01）：審査の状態を読むまでは、同梱のお題を状態に入れない（読めたあと bootChallenge で選ぶ）
  cards: [],
  answers: [],
  questionIndex: 0,
  creatorName: quickStart?.name || '',
  nextQuizFrom: quickStart?.from || '',
  groupFrom: quickStart?.group || '',
  participantName: '',
  participantToken: roomCode ? participantToken(roomCode) : '',
  manageToken: initialManageToken,
  participants: [],
  ranking: [],
  groupQuizzes: [],
  groupShared: false,
  groupStatus: '',
  rankingTotal: 0,
  rankingSelf: null,
  participantsShown: PARTICIPANTS_STEP,
  library: [],
  questionTrends: { weeklySelections: [], recentApprovals: [] },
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
let questionShownAt = 0; // 今の問題が画面に出た時刻（二度押しの見分けに使う）
let questionCatalogReady = false;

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
    const name = cleanPlayerName(value?.name);
    const age = Date.now() - Number(value?.createdAt || 0);
    if (value?.mode !== expectedMode || !name || age < 0 || age > 10 * 60 * 1000) return null;
    return { name, from: value.from === 'fresh' ? 'fresh' : '', group: value.from === 'fresh' && /^[A-Z2-9]{8}$/.test(value.group) ? value.group : '' };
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
  const openCounts = Boolean(openPeople && app.querySelector('.challenge-all-distributions')?.open);
  // 2026-11-30：開いた「ほかの方法」は、同じ画面の描き直しでは開いたままにする。
  // 2026-12-22（見直し ③6）：参加URL・投稿の文が入った「詳細」も同じ。
  const shareDetails = '[data-result-share-more],[data-result-share-fallback]';
  const shareOpen = sameView ? [...app.querySelectorAll(shareDetails)].map((detail) => detail.open) : [];
  // 2026-12-09（本人）：答え終わって結果画面に入ったときは、答えていたときの位置（下の方）のままにせず、
  // いちばん上の結果カード（理解度・称号）から見せる。シェアの欄はそこから下へスクロールして見る。
  const enteringResult = Boolean(viewKey) && !sameView && state.mode === 'result';
  if (sameView && state.mode === 'result') {
    state.resultDetailsOpen = app.querySelector('.challenge-result-details')?.open ?? state.resultDetailsOpen;
  }
  app.dataset.viewKey = viewKey;
  protectUserCopy([...collectProtectedUserCopy(state, allCards, hasTranslation), ...state.cards.filter(card => card.personalQuestion).flatMap(card => [card.title, ...card.choices])]);
  document.documentElement.dataset.challengeMode = state.mode;
  const questionViewportKey = !state.editingQuestion
    && ['creator-edit', 'participant-answer'].includes(state.mode)
    ? `${state.mode}:${state.questionIndex}`
    : '';
  const body = state.loading
    ? loadingView()
    : state.mode === 'create' ? createStartView()
      : state.mode === 'creator-edit' ? creatorEditView()
        : state.mode === 'manage' ? manageView()
          : state.mode === 'join' ? joinView()
            : state.mode === 'participant-answer' ? questionView()
              : state.mode === 'result' ? resultView()
                : state.mode === 'ranking' ? rankingView()
                  : state.mode === 'library' ? libraryView()
                    : errorView();
  app.innerHTML = body;
  app.querySelectorAll(shareDetails).forEach((detail, index) => { if (shareOpen[index]) detail.open = true; });
  if (openPeople) app.querySelectorAll('[data-participant-details]').forEach((detail) => {
    detail.open = openPeople.has(detail.dataset.participantDetails);
  });
  if (openCounts) app.querySelectorAll('.challenge-all-distributions').forEach((detail) => { detail.open = true; });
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
  scheduleNextQuizSeen();
  trackCurrentCreatorQuestionShown();
  if (state.mode === 'manage' && state.room && invitationImage.key !== invitationKey()) prepareInvitationImage();
  if (state.mode === 'result' && state.result && !state.resultImageUrl
    && !state.resultImageBusy && !state.resultImageError) {
    prepareResultImage();
  }
  if (state.mode === 'result' && state.result && celebratedResult !== shownResultKey() && isPerfectResult(state.result)) {
    celebratedResult = shownResultKey();
    celebratePerfectResult();
  }
  if (state.mode === 'result' && state.result && (state.resultImageUrl || state.resultImageError)) {
    requestAnimationFrame(startResultFeedbackSequence);
  } else if (state.mode !== 'result') {
    stopPerfectCelebration();
    stopResultFeedbackSequence();
  }
  if (questionViewportKey && questionViewportKey !== lastQuestionViewportKey) {
    questionShownAt = performance.now();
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
  if (enteringResult) {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' }));
  }
  updateAdHost(app, currentAdCandidate(), translateText('広告'));
}

async function reportQuestion(button) {
  const questionId = button?.dataset.questionId || '';
  const box = button?.closest('[data-report-box]');
  const reason = box?.querySelector('[data-report-reason]')?.value || '';
  if (!questionId || !reason) return;
  // 2026-12-05（F1 Codex 05）：すぐ非公開になるかはサーバーが通報の内容と人数で決める。返ってきた結果どおりに知らせる。
  if (!window.confirm(questionReportCopy(currentLocale, 'confirm'))) return;
  button.disabled = true;
  try {
    const reported = await reportManagedQuestion(questionId, reason);
    allCards = allCards.filter((card) => String(card.managedQuestionId || card.id) !== questionId);
    if (reported?.quarantined === true) localizedAlert('通報を受け付けました。このお題は公開ライブラリから非公開になりました。');
    else window.alert(questionReportCopy(currentLocale, 'received'));
    skipCreatorQuestion({ trackSkip: false });
  } catch (error) {
    button.disabled = false;
    setState({ error: error.message || 'question-report-failed' });
  }
}

// 2026-12-31：お祝いは1回の挑戦に1回だけ（ボードを更新すると結果の入れ物が新しくなり、紙吹雪と小窓がまた出ていた）。
let celebratedResult = '';


async function bootChallenge() {
  // The ordinary start screen does not need catalog data to paint. Keep its
  // actions disabled until reviewed questions arrive, without replacing any
  // name the visitor types while the request is pending.
  const earlyStartScreen = state.mode === 'create' && !preferredCardId && !preferredPackSlug;
  // Static pack artwork/copy need not wait for the reviewed question catalog.
  // Do not expose bundled question details before current review status arrives.
  if (state.mode === 'library') render();
  if (earlyStartScreen) {
    showNewAnswers(); // 2026-12-24（改善案11）
    render();
    app.querySelectorAll('button[data-action]').forEach((button) => { button.disabled = true; });
  }
  // 2026-11-21 (Codex review #11): invitation, board and management screens use the room's own
  // questions, so they start at once; the reviewed catalog keeps loading in the background.
  // (Codex review #16): if the review status cannot be read, never fall back to the bundled cards.
  // 2026-12-05（F1 Codex 10）：みんなのお題は画面の言語のものだけ（ほかの言語の画面は英語とその言語）
  const catalogLoad = loadManagedQuestionCards(allCards, 'challenge', catalogLanguagesFor(currentLocale), { strict: true })
    .then((cards) => { allCards = cards; questionCatalogReady = true; return true; })
    .catch(() => false);
  if (['join', 'ranking', 'manage'].includes(state.mode)) {
    startChallengeMode();
    return;
  }
  if (!(await catalogLoad)) {
    // 2026-12-05（F1 Codex 01）：トップから名前を入れて来た人も、審査の状態が読めないときは問題を出さず、
    // 名前を入れたままの開始画面と再読み込みだけにする（停止したお題を同梱のデータから出さない）。
    // 2026-12-31：読み込みを待つ間に打った名前も残す（描き直しで消えていた）。
    const creatorName = document.getElementById('creator-name')?.value || state.creatorName;
    setState({ creatorName, error: 'question-catalog-unavailable', cards: [], answers: [], mode: state.mode === 'creator-edit' ? 'create' : state.mode });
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
    saveCreatorDraft(state); // 2026-12-22（見直し ③7）：1問も答えないうちに読み直しても「途中から再開」できるように
  }
  startChallengeMode();
}

function startChallengeMode() {
  if (state.mode === 'library') {
  // 2026-12-22（見直し ③20）：検索に出す4言語の題は、最初の HTML の題（SEARCH_META）をそのまま使う
  if (!SEARCH_INDEXED_LOCALES.includes(currentLocale)) setScreenTitle('10-question packs | How well do you know me?', '人気の10問パック｜わたし理解度診断｜私のこと、ちゃんと分かってるよね？');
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
watchBrowserBack();
bootChallenge();
