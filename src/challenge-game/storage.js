// クイズの画面：端末への保存（下書き・参加の鍵・管理の鍵・あとで見るボード）とリンク。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { validQuizLength } from '../challenge/length.js';
import { isEnglish, languagePrefix, translateText } from '../i18n/runtime.js';
import { CHALLENGE_SHARE_VERSION, CREATOR_DRAFT_KEY, MANAGE_HISTORY_KEY, MANAGE_STATE_KEY, state, setState } from '../../challenge_game.js';

// 2026-12-05（F1 Gemini 7）：主催者用の管理の記録は30日で消す。前は入口（challenge_game.js）の起動の途中より後ろで
// 決めていたので、起動の最初に読むときだけ値がまだなく、30日を過ぎた記録も読んでいた。ここで先に決める。
const MANAGE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export { saveCurrentProgress, saveCreatorDraft, creatorDraft, saveParticipantDraft, participantDraft, participantDraftKey, participantToken, saveParticipantToken, boardLaterItems, saveBoardLater, forgetBoardLater, saveManageRoom, saveRecentChallenge, paintRecentChallengeSave, manageHistory, removeStorage, challengeUrl, manageUrl, replaceManageUrl };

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
    // 2026-12-05（F1 Codex 14）：発行の押し直しで同じ部屋を受け取るための値（発行の前に1回だけ作る）
    ...(typeof value.createKey === 'string' && value.createKey ? { createKey: value.createKey } : {}),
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
