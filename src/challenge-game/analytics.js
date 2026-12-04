// クイズの画面：計測と広告の場面（共有・お題一覧を長く見たか・結果の操作・作る画面で見せたお題）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。
import { answeredQuestionCount } from '../challenge/length.js';
import { recordQuestionSelectionEvent } from '../questions/catalog.js';
import { updateAdHost } from '../ads/adsense.js';
import { AD_PLACEMENTS } from '../ads/placement-policy.js';
import { translateText } from '../i18n/runtime.js';
import { trackAnalyticsEvent } from '../analytics/events.js';
import { sendChallengeDailyAction } from '../analytics/client-daily-actions.js';
import { sendChallengeShareAction } from '../analytics/client-share-actions.js';
import { app, state, questionCatalogReady } from '../../challenge_game.js';
import { participantToken } from './storage.js';
import { dailyResultAttempt } from './actions/participant.js';

export { trackChallengeShare, currentAdCandidate, trackDailyResultAction, trackShareButtonPress, scheduleDailyReportView, trackCurrentCreatorQuestionShown };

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

let dailyReportObserver = null;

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
