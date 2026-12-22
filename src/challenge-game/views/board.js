// クイズの画面：理解度ボード（あとで見るボードを含む）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { boardCopy } from '../../i18n/challenge-board-copy.js';
import { challengeCopy } from '../../i18n/challenge-copy.js';
import { nextQuizCopy } from '../../i18n/next-quiz-copy.js';
import { tagShareUrl } from '../../platform/resultShare.js';
import { languagePrefix, currentLocale, translateText } from '../../i18n/runtime.js';
import { QUESTION_COUNT, roomCode, state, setState } from '../../../challenge_game.js';
import { boardLaterItems, challengeUrl } from '../storage.js';
import { escapeHtml } from '../copy.js';
import { shell, errorView } from './common.js';

export { understandingBoard, refreshBoard, rankingView, boardLaterListView };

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
  // 2026-12-05（F1 Codex 04）：主催者の画面では、ボードと一緒に参加人数・参加者の一覧も同じ時点の値に更新する
  // （前は回答済みの人数だけが新しくなり「1人回答済み／0人参加」と出ることがあった）。
  if (mode === 'manage' && state.manageToken) return refreshManageBoard(roomCode, state.manageToken);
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

async function refreshManageBoard(roomCode, manageToken) {
  const response = await fetch(`/api/challenge/rooms/${roomCode}/manage`, {
    headers: { 'x-challenge-manage-token': manageToken },
  });
  const data = await response.json();
  if (state.roomCode !== roomCode || state.mode !== 'manage') return;
  if (!response.ok) throw new Error(data.error || 'manage-forbidden');
  setState({
    room: data.room,
    participants: data.participants || [],
    ranking: data.board || [],
    error: '',
  });
}

function rankingView() {
  if (!state.room) return errorView();
  return shell('UNDERSTANDING BOARD', '理解度ボード', '',
    `${understandingBoard(state.ranking, state.room.questionCount || QUESTION_COUNT)}
    <section class="challenge-panel">
      <a class="challenge-secondary" href="/challenge?room=${state.room.code}">このクイズに挑戦する</a>
      <button class="challenge-secondary" data-action="copy-url" data-copy-value="${escapeHtml(tagShareUrl(challengeUrl(state.room.code), 'copy', 'board'))}">挑戦用URLをコピー</button>
      <a class="challenge-secondary" href="/challenge">自分も作る</a>
      <a class="challenge-secondary" href="${languagePrefix}/challenge/library" data-testid="other-themes">${escapeHtml(nextQuizCopy(currentLocale, 'themes'))}</a>
    </section>
    ${boardLaterView(state.room.code)}`);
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
