// クイズの画面の操作：「この仲間のクイズ」に並べる・外す（2026-12-24・改善案10）。
import { state, setState } from '../../../challenge_game.js';
import { groupSource, participantToken } from '../storage.js';

export { changeGroup };

async function changeGroup(share) {
  const { roomCode, manageToken } = state;
  if (state.groupStatus === 'sending' || !roomCode || !manageToken) return;
  const from = groupSource(roomCode);
  setState({ groupStatus: 'sending' });
  try {
    const response = await fetch(`/api/challenge/rooms/${roomCode}/group`, {
      method: share ? 'POST' : 'DELETE',
      headers: { 'content-type': 'application/json', 'x-challenge-manage-token': manageToken, ...(share ? { 'x-challenge-participant-token': participantToken(from) } : {}) },
      ...(share ? { body: JSON.stringify({ from }) } : {}),
    });
    const data = await response.json();
    if (state.roomCode !== roomCode) return;
    if (!response.ok) return setState({ groupStatus: data.error === 'group-name' ? 'name' : 'failed' });
    setState({ groupStatus: '', groupShared: Boolean(data.groupShared), groupQuizzes: data.group || [] });
  } catch {
    if (state.roomCode === roomCode) setState({ groupStatus: 'failed' });
  }
}
