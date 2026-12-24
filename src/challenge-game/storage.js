// クイズの画面：端末への保存（下書き・参加の鍵・管理の鍵・あとで見るボード）とリンク。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { validQuizLength } from '../challenge/length.js';
import { isEnglish, languagePrefix, translateText } from '../i18n/runtime.js';
import { CHALLENGE_SHARE_VERSION, CREATOR_DRAFT_KEY, MANAGE_HISTORY_KEY, MANAGE_STATE_KEY, state, setState } from '../../challenge_game.js';

// 2026-12-05（F1 Gemini 7）：主催者用の管理の記録は30日で消す。前は入口（challenge_game.js）の起動の途中より後ろで
// 決めていたので、起動の最初に読むときだけ値がまだなく、30日を過ぎた記録も読んでいた。ここで先に決める。
const MANAGE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export { saveCurrentProgress, saveCreatorDraft, creatorDraft, saveParticipantDraft, participantDraft, participantDraftKey, participantToken, saveParticipantToken, keepEarlierParticipant, pendingJoinKey, clearPendingJoin, boardLaterItems, saveBoardLater, forgetBoardLater, saveManageRoom, keepGroupSource, groupSource, forgetManageRoom, saveRecentChallenge, paintRecentChallengeSave, manageHistory, removeStorage, challengeUrl, manageUrl, replaceManageUrl, moveAddress, watchBrowserBack, draftHasWork, earlierDrafts, keepEarlierDraft, takeEarlierDraft };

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
    // 2026-12-22：答え終わりから作り始めた印（same＝同じ問題・fresh＝新しい問題）。送り返しの一言と、作り終えた数に使う
    ...(value.nextQuizFrom ? { nextQuizFrom: value.nextQuizFrom } : {}),
    ...(value.nextQuizFrom && value.groupFrom ? { groupFrom: value.groupFrom } : {}),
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

// 2026-12-22（見直し ③7・③8）：1問も答えず、お題も直していない下書きは、確かめずに作り直してよい。
function draftHasWork(draft) {
  return Boolean(draft) && (draft.answers.some((answer) => Number.isInteger(answer)) || draft.cards.some((card) => card?.personalQuestion));
}

// 2026-12-22（見直し ③8）：途中まで答えた下書きがあるのに新しく作り始めたとき、前の下書きは消さずに別の置き場へ移す
// （前は確かめもなく上書きしていた）。新しい順に3つまで・30日で消える。開始の画面の「途中保存あり」から戻れる。
const EARLIER_DRAFTS_KEY = 'watachan-challenge-earlier-drafts:v1';

function earlierDrafts() {
  const list = readStorage(EARLIER_DRAFTS_KEY);
  return (Array.isArray(list) ? list : []).filter((draft) => draft && typeof draft.creatorName === 'string'
    && Array.isArray(draft.cards) && validQuizLength(draft.cards.length) && Array.isArray(draft.answers)
    && Number(draft.updatedAt) > Date.now() - MANAGE_KEEP_MS).slice(0, 3);
}

function keepEarlierDraft() {
  const draft = creatorDraft();
  if (draftHasWork(draft)) writeStorage(EARLIER_DRAFTS_KEY, [draft, ...earlierDrafts()].slice(0, 3));
}

// 取り出す（置き場から外す）。restore のときは今の下書きの場所へ戻し、今の下書きは入れ替わりに置き場へ移す。
function takeEarlierDraft(index, { restore = false } = {}) {
  const list = earlierDrafts();
  const [draft] = list.splice(index, 1);
  if (!draft) return null;
  const current = restore ? creatorDraft() : null;
  if (restore && !writeStorage(CREATOR_DRAFT_KEY, draft)) return null;
  const rest = draftHasWork(current) ? [current, ...list] : list;
  if (rest.length) writeStorage(EARLIER_DRAFTS_KEY, rest); else removeStorage(EARLIER_DRAFTS_KEY);
  return draft;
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

// 2026-12-22（見直し G2）：この端末で別の人が参加したとき、前の人の参加の鍵は消さずに別の置き場へ移す（画面から開く入口は作らない）。
function keepEarlierParticipant(code, token) {
  const key = `watachan-challenge-earlier-tokens:${code}`;
  const earlier = readStorage(key);
  writeStorage(key, [token, ...(Array.isArray(earlier) ? earlier : [])].filter((item, index, list) => list.indexOf(item) === index).slice(0, 50));
}

// 2026-12-22（見直し ③11）：「挑戦する」を押したときに部屋ごとに1回だけ作る値。参加できたら消す。返事だけが途切れたときは、
// 読み直したあとの押し直しでも同じ値を送り、サーバーは同じ参加者を返す。名前を変えて押したときは別の人として作り直す。
const pendingJoins = new Map();
function pendingJoinStorageKey(code) { return `watachan-challenge-join:${code}`; }
function pendingJoinKey(code, name) {
  const saved = pendingJoins.get(code) || readStorage(pendingJoinStorageKey(code));
  if (saved && saved.name === name && /^[a-f0-9]{48}$/.test(saved.key || '')) return saved.key;
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const next = { name, key: Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('') };
  pendingJoins.set(code, next);
  writeStorage(pendingJoinStorageKey(code), next);
  return next.key;
}
function clearPendingJoin(code) {
  pendingJoins.delete(code);
  removeStorage(pendingJoinStorageKey(code));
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
// 2026-12-22（見直し ③12）：日付は「作った日」（部屋の期限の30日前）で残す。前は回答管理を開くたびに今の時刻に変わり、
// 期限が切れた部屋が「最近作った診断」に長く残っていた。期限が分からないときは、前に残した日付をそのまま使う。
function saveManageRoom(code, token, creatorName, expiresAt) {
  const history = manageHistory();
  const createdAt = Number(expiresAt) > 0 ? Number(expiresAt) - MANAGE_KEEP_MS : 0;
  const updatedAt = createdAt || Number(history.find((item) => item.code === code)?.updatedAt) || Date.now();
  const next = [
    { code, token, creatorName, updatedAt },
    ...history.filter((item) => item.code !== code),
  ].sort((left, right) => (Number(right.updatedAt) || 0) - (Number(left.updatedAt) || 0)).slice(0, MANAGE_KEEP_MAX);
  return writeStorage(MANAGE_HISTORY_KEY, next);
}

// 2026-12-24（改善案10）：作ったクイズが、どのクイズに答えたあとのものか。「この仲間に見せる」を押したときだけサーバーへ送る。
const GROUP_SOURCE_KEY = 'watachan-challenge-group-source:v1';
function groupSources() {
  const value = readStorage(GROUP_SOURCE_KEY);
  return Array.isArray(value) ? value.filter((item) => /^[A-Z2-9]{8}$/.test(item?.code) && /^[A-Z2-9]{8}$/.test(item?.from)) : [];
}
function keepGroupSource(code, from) {
  if (!/^[A-Z2-9]{8}$/.test(from || '') || from === code) return;
  writeStorage(GROUP_SOURCE_KEY, [{ code, from }, ...groupSources().filter((item) => item.code !== code)].slice(0, MANAGE_KEEP_MAX));
}
function groupSource(code) {
  return groupSources().find((item) => item.code === code)?.from || '';
}

// サーバーが「ない・期限が切れた」と答えた部屋だけを、最近作った診断の一覧から外す。
function forgetManageRoom(code) {
  writeStorage(MANAGE_HISTORY_KEY, manageHistory().filter((item) => item.code !== code));
}

function saveRecentChallenge() {
  if (!state.roomCode || !state.manageToken || !state.room) return;
  // 2026-11-21 (Codex review #7): only report success when the device actually kept it.
  const saved = saveManageRoom(state.roomCode, state.manageToken, state.room.creatorName, state.room.expiresAt);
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
  shownPage = pageOf(new URL(manageUrl(code), location.origin));
  if (typeof window.__WATACHAN_REPLACE_MANAGE_URL__ === 'function'
    && window.__WATACHAN_REPLACE_MANAGE_URL__(code, token, manageUrl(code))) return;
  const nextState = { ...(history.state || {}), [MANAGE_STATE_KEY]: { code, token } };
  history.replaceState(nextState, '', manageUrl(code));
}

// 2026-12-22（見直し G1）：結果から「私のことも当ててみて」へ進むときは履歴を1つ足し、「戻る」で結果に戻れるようにする。
// 画面はこのページの中で描きかえているので、戻る・進むで住所が変わったときは、その住所の画面を読み直して開く。
// 見比べるのは道と部屋の番号だけ（計測の印などは、開いたあとに住所から外れることがある）。
function pageOf(url) { return `${url.pathname}?room=${new URLSearchParams(url.search).get('room') || ''}`; }
let shownPage = pageOf(location);
function moveAddress(url, { push = false } = {}) {
  if (push) history.pushState(null, '', url);
  else history.replaceState(null, '', url);
  shownPage = pageOf(new URL(url, location.origin));
}
function watchBrowserBack() {
  window.addEventListener('popstate', () => {
    if (pageOf(location) !== shownPage) location.reload(); // 「#」だけの移動はそのまま
  });
}
