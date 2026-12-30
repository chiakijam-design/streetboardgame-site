// クイズの画面：画面のボタンと入力欄に操作を結びつける（bindEvents）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { answeredQuestionCount, answerGapBeforeLater } from '../challenge/length.js';
import { copyPlainData } from '../core/old-browsers.js';
import { bindResultShare } from '../platform/resultShare.js';
import { challengeInvitePayload } from '../platform/inviteShare.js';
import { currentLocale, translateText } from '../i18n/runtime.js';
import { trackAnalyticsEvent } from '../analytics/events.js';
import { app, state, setState, reportQuestion, questionShownAt } from '../../challenge_game.js';
import { saveBoardLater, forgetBoardLater, saveRecentChallenge } from './storage.js';
import { trackChallengeShare, trackDailyResultAction, trackNextQuiz, trackShareButtonPress } from './analytics.js';
import { resultSharePayload } from './result-image.js';
import { bindPersonalLibrary } from './views/personal.js';
import { refreshBoard } from './views/board.js';
import { startCreate, captureCreatorConsent, saveCreatorQuestionEdit, cancelCreatorQuestionEdit, skipCreatorQuestion, jumpQuestion, previousBuilderQuestion, resumeCreate, resumeEarlierDraft, deleteEarlierDraft, deleteCreatorDraft, createChallengeRoom, submitCreatorQuestionCandidates, startRoleSwap, startFreshQuiz } from './actions/creator.js';
import { answerQuestion, joinRoom, retryChallenge, startNextPerson } from './actions/participant.js';
import { invitationImage, invitationKey, copyValue, retryInvitationImage } from './actions/share.js';
import { changeGroup } from './actions/group.js';
import { refreshManageRoom, showMoreParticipants } from './actions/load.js';

export { bindEvents };

// 2026-12-31：二度押しの2回目が次の問題の答えになるのを防ぐ。2回目を「押し始めた」のが、次の問題が出る前か、
// 出てから0.25秒より前なら二度押しとみなす（押し終わりで測ると、ゆっくりめの二度押しを見のがす）。
// それより後の押しは、続けて押していても新しい答えとして受ける（前は0.4秒以内に続けて押すと、答えが入らず同じ問題に残っていた）。
const DOUBLE_PRESS_MS = 250;
let pressStartedAt = 0;
let watchingPress = false;
function watchPressStart() {
  if (watchingPress) return;
  watchingPress = true;
  document.addEventListener('pointerdown', (event) => { pressStartedAt = event.timeStamp; }, { capture: true, passive: true });
}
const isDoublePress = (event) => event.detail > 1 && pressStartedAt - questionShownAt < DOUBLE_PRESS_MS;

function bindEvents() {
  watchPressStart();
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
    const original = copyPlainData(state.cards[state.questionIndex]);
    const cards = state.cards.slice();
    cards[state.questionIndex] = { ...original, personalQuestion:true, personalSubmissionConsent:original.personalQuestion === true && original.personalSubmissionConsent === true };
    setState({
      cards,
      editingQuestion: true,
      editingOriginalCard: original,
      editingOriginalAnswer: state.answers[state.questionIndex],
      error: '',
    });
    // 2026-11-21 (Codex review #18): keep the keyboard position — move into the question field.
    document.getElementById('builder-question')?.focus();
  });
  document.querySelector('[data-action="custom-question"]')?.addEventListener('click', () => {
    captureCreatorConsent();
    const cards = state.cards.slice();
    const original = copyPlainData(cards[state.questionIndex]);
    cards[state.questionIndex] = {
      id: `USR${Date.now()}${state.questionIndex}`,
      sourceId: '',
      category: '自作のお題',
      personalQuestion: true,
      personalSubmissionConsent: false,
      title: '',
      choices: ['', '', '', '', ''],
    };
    setState({ cards, editingQuestion: true, editingOriginalCard: original, editingOriginalAnswer: state.answers[state.questionIndex], error: '' });
    document.getElementById('builder-question')?.focus();
  });
  document.querySelector('[data-action="save-question-edit"]')?.addEventListener('click', saveCreatorQuestionEdit);
  document.querySelector('[data-action="cancel-question-edit"]')?.addEventListener('click', cancelCreatorQuestionEdit);
  document.querySelector('[data-action="previous-builder-question"]')?.addEventListener('click', previousBuilderQuestion);
  document.querySelectorAll('[data-action="builder-answer"]').forEach((button) => {
    const questionIndex = state.questionIndex;
    button.addEventListener('click', (event) => {
      if (isDoublePress(event) || state.questionIndex !== questionIndex) return;
      answerQuestion(Number(button.dataset.choice));
    });
  });
  // finish-now は、3問目・5問目のあとに出る大きな案内のボタン（2026-12-24）
  document.querySelectorAll('[data-action="finish-early"], [data-action="finish-now"]').forEach((button) => button.addEventListener('click', () => {
    const count = answeredQuestionCount(state.cards, state.answers);
    if (!state.loading && count && answerGapBeforeLater(state.cards, state.answers) < 0) { captureCreatorConsent(); setState({ finishCount: count, error: '' }); }
  }));
  document.querySelector('[data-action="cancel-finish"]')?.addEventListener('click', () => setState({ finishCount: 0 }));
  document.querySelector('[data-action="confirm-finish"]')?.addEventListener('click', () => {
    const count = answeredQuestionCount(state.cards, state.answers);
    if (count && count === state.finishCount && answerGapBeforeLater(state.cards, state.answers) < 0) createChallengeRoom(state.answers.slice(0, count));
  });
  document.querySelector('[data-action="resume-create"]')?.addEventListener('click', resumeCreate);
  document.querySelector('[data-action="delete-draft"]')?.addEventListener('click', deleteCreatorDraft);
  document.querySelectorAll('[data-action="resume-earlier"]').forEach((button) => button.addEventListener('click', () => resumeEarlierDraft(Number(button.dataset.index))));
  document.querySelectorAll('[data-action="delete-earlier"]').forEach((button) => button.addEventListener('click', () => deleteEarlierDraft(Number(button.dataset.index))));
  document.querySelectorAll('[data-action="jump-question"]').forEach((button) => {
    button.addEventListener('click', () => jumpQuestion(button.dataset.kind, Number(button.dataset.index)));
  });
  document.querySelectorAll('[data-action="answer"]').forEach((button) => {
    const questionIndex = state.questionIndex;
    button.addEventListener('click', (event) => {
      // A fast response may render the next question before the second click lands.
      if (isDoublePress(event) || state.questionIndex !== questionIndex) return;
      answerQuestion(Number(button.dataset.choice));
    });
  });
  document.querySelectorAll('[data-action="copy-url"]').forEach((button) => {
    button.addEventListener('click', () => copyValue(button));
  });
  document.querySelector('[data-action="save-recent-challenge"]')?.addEventListener('click', saveRecentChallenge);
  document.querySelector('[data-action="save-board-later"]')?.addEventListener('click', (event) => saveBoardLater(event.currentTarget.dataset.room));
  document.querySelector('[data-action="forget-board-later"]')?.addEventListener('click', (event) => forgetBoardLater(event.currentTarget.dataset.room));
  document.querySelector('[data-action="refresh-manage"]')?.addEventListener('click', (event) => refreshManageRoom(event.currentTarget));
  document.querySelector('[data-action="more-participants"]')?.addEventListener('click', (event) => showMoreParticipants(event.currentTarget));
  document.querySelector('[data-action="retry-invitation-image"]')?.addEventListener('click', retryInvitationImage);
  document.querySelector('[data-action="retry-question-submit"]')?.addEventListener('click', submitCreatorQuestionCandidates);
  document.querySelector('[data-action="report-question"]')?.addEventListener('click', (event) => reportQuestion(event.currentTarget));
  document.querySelector('[data-action="join"]')?.addEventListener('click', joinRoom);
  document.querySelector('[data-action="refresh-board"]')?.addEventListener('click', () => {
    refreshBoard().catch(error => setState({ error: error.message }));
  });
  document.querySelector('[data-action="retry-challenge"]')?.addEventListener('click', retryChallenge);
  document.querySelector('[data-action="next-person"]')?.addEventListener('click', startNextPerson);
  // 2026-12-05（F1 Codex 18）：結果から読みものへ進んだ回数を数える（日本の計測の条件を満たす訪問だけ・名前や部屋の番号は送らない）
  app.querySelector('[data-testid="answer-check-guide"] a')?.addEventListener('click', () => trackAnalyticsEvent('guide_link_open'));
  document.querySelector('[data-action="swap-roles"]')?.addEventListener('click', startRoleSwap);
  document.querySelector('[data-action="start-fresh-quiz"]')?.addEventListener('click', startFreshQuiz);
  document.querySelectorAll('[data-action="group-share"], [data-action="group-leave"]').forEach((button) => button.addEventListener('click', () => changeGroup(button.dataset.action === 'group-share')));
  // 主催者の画面の住所には管理の鍵の控えがひもづくので、「#」のリンクにせず画面の中だけで動かす
  document.querySelector('[data-action="jump-invite-share"]')?.addEventListener('click', () => {
    const share = document.querySelector('[data-testid="challenge-share-screen"] [data-result-share]');
    share?.focus({ preventScroll: true });
    share?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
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
