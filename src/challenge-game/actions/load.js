// クイズの画面の操作：部屋・管理・ボード・お題一覧・結果を読み込む。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { currentLocale } from '../../i18n/runtime.js';
import { trackAnalyticsEvent } from '../../analytics/events.js';
import { rememberShareArrival, sendShareFunnel } from '../../analytics/client-share-funnel.js';
import { PARTICIPANTS_STEP, QUESTION_COUNT, roomCode, state, setState } from '../../../challenge_game.js';
import { participantDraft, saveManageRoom, forgetManageRoom } from '../storage.js';
import { rememberSeenAnswers } from '../../platform/new-answers.js';
import { stopResultFeedbackSequence } from '../views/result.js';
import { boardPatch, participantHeaders, refreshBoard } from '../views/board.js';

export { loadRoom, loadManageRoom, refreshManageRoom, showMoreParticipants, loadRanking, loadResult };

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
      setState({ result, ...boardPatch(result.board, result), mode: 'result', resultDetailsOpen: true });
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
    if (response.status === 404 && data.error === 'room-not-found') forgetManageRoom(state.roomCode);
    if (!response.ok) throw new Error(data.error || 'manage-forbidden');
    saveManageRoom(state.roomCode, state.manageToken, data.room.creatorName, data.room.expiresAt);
    rememberSeenAnswers(state.roomCode, data.room.completedParticipants);
    setState({
      loading: false,
      room: data.room,
      cards: data.room.cards,
      participants: data.participants || [],
      ...boardPatch(data.board, data),
      mode: 'manage',
    });
  } catch (error) {
    setState({ loading: false, mode: 'error', error: error.message });
  }
}

// 2026-12-22（見直し ③6）：「回答状況を更新」は画面を出したまま中身だけ取り直す（前は読み込み中の画面に替わり、
// 見ていた位置が飛び、開いた詳細が全部閉じていた）。
async function refreshManageRoom(button) {
  // iPhone（Safari）は、描き直しで一瞬短くなった画面に合わせて位置を詰めたままにするので、ボタンの見えていた高さに戻す。
  const top = button?.getBoundingClientRect().top;
  if (button) button.disabled = true;
  try {
    await refreshBoard();
  } catch (error) {
    setState({ error: error.message });
  }
  keepPlaceAt(document.querySelector('[data-action="refresh-manage"]'), top);
}

function keepPlaceAt(next, top) {
  next?.focus({ preventScroll: true });
  const keepPlace = () => {
    const moved = next && top !== undefined ? next.getBoundingClientRect().top - top : 0;
    if (Math.abs(moved) > 1) window.scrollBy({ top: moved, left: 0, behavior: 'instant' });
  };
  keepPlace();
  requestAnimationFrame(keepPlace);
}

// 2026-12-22：参加者の回答は100人ずつ出す（500人分をいっぺんに描くとスマホで重い）。人数と割合は全員分のまま。
function showMoreParticipants(button) {
  const shown = state.participantsShown;
  const top = button?.getBoundingClientRect().top;
  setState({ participantsShown: shown + PARTICIPANTS_STEP });
  // 押したボタンの場所に、続きの1人目が来る
  keepPlaceAt(document.querySelectorAll('[data-participant-details] summary')[shown], top);
}

async function loadRanking() {
  if (!state.roomCode) return setState({ loading: false, mode: 'error', error: 'room-not-found' });
  setState({ loading: true, error: '' });
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/ranking`, participantHeaders());
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'room-not-found');
    setState({
      loading: false,
      room: data.room,
      ...boardPatch(data.participants, data),
      mode: 'ranking',
    });
  } catch (error) {
    setState({ loading: false, mode: 'error', error: error.message });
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
    resultDetailsOpen: true,
    ...boardPatch(data.board, data),
    resultImageUrl: '',
    resultStoryUrl: '',
    resultImageBusy: false,
    resultImageError: '',
    mode: 'result',
  });
}
