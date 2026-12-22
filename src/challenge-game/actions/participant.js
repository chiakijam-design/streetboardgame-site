// クイズの画面の操作：参加して答える（前の問題・答える・途中の保存・参加・やり直し）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { currentLocale } from '../../i18n/runtime.js';
import { trackAnalyticsEvent, trackGamePlay } from '../../analytics/events.js';
import { sendShareFunnel } from '../../analytics/client-share-funnel.js';
import { AUTOMATIC_BOARD_POLICY, quizFeedbackSoundPlayer, state, setState } from '../../../challenge_game.js';
import { saveCurrentProgress, saveCreatorDraft, saveParticipantDraft, participantDraftKey, participantToken, saveParticipantToken, keepEarlierParticipant, removeStorage, pendingJoinKey, clearPendingJoin } from '../storage.js';
import { showNameRequired } from '../views/common.js';
import { captureCreatorConsent, createChallengeRoom } from './creator.js';
import { loadResult } from './load.js';
import { answeredQuestionCount } from '../../challenge/length.js';
import { cleanPlayerName } from '../../challenge/name.js';

export { dailyResultAttempt, previousQuestion, answerQuestion, joinRoom, retryChallenge, startNextPerson };

let dailyResultAttempt = 0;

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
    // 2026-12-05（F1 Gemini 2）：途中に答えていない問題が残っているときは、最後の答えを保存してから、
    // 最初の未回答の問題へ移る（前は何も起きずに止まっていた）。完成のボタンの下にその番号の案内が出る。
    const gap = answeredQuestionCount(state.cards, answers);
    if (gap < state.cards.length) {
      const next = { answers, questionIndex: gap, editingQuestion: false, error: '' };
      saveCreatorDraft({ ...state, ...next });
      return setState(next);
    }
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
    // 2026-12-22（見直し B1）：音は待たない。電話や画面ロックのあとなどに音の準備が返事をしないと、答えは保存されたのに
    // 同じ問題のままボタンが全部押せなくなっていた。鳴らせないときは黙って次へ進む。
    void quizFeedbackSoundPlayer.play(data.match === true).catch(() => {});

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

async function joinRoom() {
  if (state.loading) return;
  quizFeedbackSoundPlayer.prime();
  const name = cleanPlayerName(document.getElementById('participant-name')?.value);
  if (!name) return showNameRequired('participant-name');
  setState({ loading: true, participantName: name, error: '' });
  try {
    const headers = { 'content-type': 'application/json' };
    if (state.participantToken) headers['x-challenge-participant-token'] = state.participantToken;
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}/join`, {
      method: 'POST',
      headers,
      // 2026-12-22（見直し ③11）：参加の返事だけが途切れても、押し直しで参加者が2人にならないよう同じ値を送る
      body: JSON.stringify({ name, boardPolicy: AUTOMATIC_BOARD_POLICY, joinKey: pendingJoinKey(state.roomCode, name) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'join-failed');
    clearPendingJoin(state.roomCode);
    const earlierToken = participantToken(state.roomCode);
    if (earlierToken && earlierToken !== data.participantToken) keepEarlierParticipant(state.roomCode, earlierToken);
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

// 2026-12-22（見直し G2）：1台のスマホを回して、次の人が自分の名前で参加する。前の人の名前・答え・結果は画面から外す。
// 前の人の参加の鍵は、次の人が参加できたときに別の置き場へ移す（参加しないで開き直せば、今までどおり前の人の結果が開く）。
async function startNextPerson() {
  if (!state.result || state.loading) return;
  setState({ loading: true, error: '' });
  let room = state.room;
  try {
    const response = await fetch(`/api/challenge/rooms/${state.roomCode}`);
    const data = await response.json();
    if (response.ok) room = data.room;
  } catch { /* つながらないときは、今の部屋の情報のまま名前の画面へ */ }
  dailyResultAttempt += 1;
  setState({
    loading: false, answerPending: false, room, cards: room.cards, mode: 'join',
    participantName: '', participantToken: '', answers: [], questionIndex: 0,
    result: null, resultImageUrl: '', resultStoryUrl: '', resultImageBusy: false, resultImageError: '',
  });
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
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
