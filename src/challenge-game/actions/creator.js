// クイズの画面の操作：作る（下書き・問題を選ぶ・直す・飛ばす・完成して部屋を作る・お題を送る・役割の交代）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { autoSavePersonalQuestion, submissionEligibleCards, publicQuizCards } from '../../questions/personal-library.js';
import { validQuizLength, completedCreatorQuiz } from '../../challenge/length.js';
import { cleanPlayerName } from '../../challenge/name.js';
import { pickChallengeCards } from '../../challenge/data.js';
import { questionPackBySlug, questionPackCards, packStartPlan } from '../../challenge/packs.js';
import { seasonalCard, withSeasonalCards } from '../../challenge/seasonal-packs.js';
import { changedQuestionCandidates, hiddenQuestionIdSet, recordQuestionSelectionEvent, submitQuestionCandidates } from '../../questions/catalog.js';
import { editedQuestionValue } from '../../i18n/display-copy.js';
import { submissionSourceMode } from '../../questions/question-language.js';
import { isEnglish, languagePrefix, currentLocale, translateText } from '../../i18n/runtime.js';
import { sendShareFunnel } from '../../analytics/client-share-funnel.js';
import { QUESTION_COUNT, CREATOR_DRAFT_KEY, app, allCards, roomCode, preferredCardId, preferredPackSlug, state, questionCatalogReady, setState } from '../../../challenge_game.js';
import { rememberSeenAnswers } from '../../platform/new-answers.js';
import { saveCurrentProgress, saveCreatorDraft, creatorDraft, draftHasWork, keepEarlierDraft, takeEarlierDraft, moveAddress, participantToken, saveManageRoom, keepGroupSource, removeStorage, replaceManageUrl } from '../storage.js';
import { trackDailyResultAction, trackNextQuiz } from '../analytics.js';
import { showNameRequired } from '../views/common.js';
import { personalStorage } from '../views/personal.js';

export { startCreate, captureCreatorConsent, autoSaveCreatorEdit, saveCreatorQuestionEdit, cancelCreatorQuestionEdit, skipCreatorQuestion, jumpQuestion, previousBuilderQuestion, toCreatorDraftCard, resumeCreate, resumeEarlierDraft, deleteEarlierDraft, deleteCreatorDraft, createChallengeRoom, submitCreatorQuestionCandidates, startRoleSwap, startFreshQuiz };

function startCreate() {
  const name = cleanPlayerName(document.getElementById('creator-name')?.value);
  if (!name) return showNameRequired('creator-name', { creatorName: '' });
  // 2026-12-04（Astra 見直し02）：「私のことも当ててみて」で引き継いだ短いクイズ（1〜9問）も、名前だけ変えて同じ問題・答えに戻る。
  if (state.renamingDraft && Array.isArray(state.cards) && validQuizLength(state.cards.length)) {
    const renamed = { ...state, creatorName: name, error: '', mode: 'creator-edit', editingQuestion: false, renamingDraft: false };
    saveCreatorDraft(renamed);
    return setState(renamed);
  }
  if (allCards.length < QUESTION_COUNT) return setState({ error: 'questions-unavailable' });
  const preferredPack = questionPackBySlug(preferredPackSlug, isEnglish);
  let packedCards = questionPackCards(allCards, preferredPackSlug, isEnglish, QUESTION_COUNT);
  // 2026-12-03 (Astra prev #1-11): as the pack page says, when some pack questions are under review, other public
  // questions fill the quiz up to 10 (before, creation stopped with an error).
  // 2026-12-04（Astra 見直し10）：決まりは packStartPlan（紹介のページ・作成の画面と同じ）。
  if (preferredPack && packStartPlan(packedCards.length, allCards.length, QUESTION_COUNT) === 'fill') {
    const used = new Set(packedCards.map((card) => String(card.id)));
    packedCards = [...packedCards, ...pickChallengeCards(allCards.filter((card) => !used.has(String(card.id))), QUESTION_COUNT - packedCards.length)];
  }
  if (preferredPack && packedCards.length !== QUESTION_COUNT) {
    return setState({ error: 'questions-unavailable' });
  }
  const preferredCard = allCards.find((card) => card.id === preferredCardId) || seasonalCard(preferredCardId, isEnglish);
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
    createKey: '',
    nextQuizFrom: state.nextQuizFrom ? 'fresh' : '',
    groupFrom: state.nextQuizFrom ? state.groupFrom : '',
  };
  keepEarlierDraft(); // 2026-12-22（見直し ③8）：途中まで答えた前の下書きを上書きで消さない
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
  const answers = state.answers.slice();
  // 2026-12-31：問題と一緒に答えも元へ戻す（途中で「自分のお題」を開くと、書きかけの保存で答えが消えていた）。
  if (state.editingOriginalCard) {
    cards[state.questionIndex] = state.editingOriginalCard;
    if (Number.isInteger(state.editingOriginalAnswer)) answers[state.questionIndex] = state.editingOriginalAnswer;
  }
  const next = { cards, answers, editingQuestion: false, editingOriginalCard: null, error: '' };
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
    createKey: typeof draft.createKey === 'string' ? draft.createKey : '',
    nextQuizFrom: ['same', 'fresh'].includes(draft.nextQuizFrom) ? draft.nextQuizFrom : '',
    groupFrom: typeof draft.groupFrom === 'string' ? draft.groupFrom : '',
    editingQuestion: false,
    error: swap.replaced ? 'draft-question-replaced' : '',
  });
}

// 2026-12-22（見直し ③8）：前に途中でやめた下書きへ戻る・消す
function resumeEarlierDraft(index) {
  if (takeEarlierDraft(index, { restore: true })) resumeCreate();
  else setState({ error: 'draft-not-found' });
}

function deleteEarlierDraft(index) {
  takeEarlierDraft(index);
  setState({ error: '' });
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
  // 2026-12-05（F1 Codex 03）：消した下書きは画面の上にも残さない（「名前入力に戻る」のあとに消して作り直すと、
  // 名前を変えるだけの分岐が消した問題と答えを新しい名前で保存し直していた）。入れた名前の欄はそのまま。
  setState({ error: '', renamingDraft: false, cards: [], answers: [], questionIndex: 0, editingQuestion: false, editingOriginalCard: null, finishCount: 0 });
}

function newCreateKey() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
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
  // 季節のパックのお題も、直していなければ「元のお題のまま」として扱う（投稿の候補にしない・2026-12-24）
  const knownCards = withSeasonalCards(allCards);
  const cards = completed.cards.map((card, index) => {
    const source = knownCards.find((item) => String(item.id) === String(card.sourceId || ''));
    const changed = !source || card.title !== source.title
      || card.choices.some((choice, choiceIndex) => choice !== source.choices[choiceIndex]);
    return { ...card, id: changed ? `USR${Date.now()}${index}` : source.id };
  });
  const candidates = changedQuestionCandidates(submissionEligibleCards(cards, state.questionSubmissionConsent), knownCards);
  const submissionConsent = candidates.length > 0;
  // 2026-12-05（F1 Codex 14）：発行の前に1回だけ作る値を下書きに残し、押し直しでも同じ値を送る（返事だけが途切れても部屋は1つ）
  const createKey = state.createKey || newCreateKey();
  if (createKey !== state.createKey) saveCreatorDraft({ ...state, createKey });
  setState({ loading: true, error: '', createKey });
  try {
    const response = await fetch('/api/challenge/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ creatorName: state.creatorName, cards: publicQuizCards(cards), answers, createKey }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'create-failed');
    saveManageRoom(data.code, data.manageToken, data.room.creatorName, data.room.expiresAt);
    rememberSeenAnswers(data.code, 0);
    sendShareFunnel('created', currentLocale, data.code);
    if (state.nextQuizFrom) { trackNextQuiz('created', state.nextQuizFrom); keepGroupSource(data.code, state.groupFrom); }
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
      groupQuizzes: [],
      groupShared: false,
      groupStatus: '',
      rankingTotal: 0,
      rankingSelf: null,
      mode: 'manage',
      finishCount: 0,
      createKey: '',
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
      // 2026-12-05（F1 Codex 10）：書いた画面の言語で送る（スペイン語の画面の問題を英語として送らない）
      sourceMode: submissionSourceMode(currentLocale),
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
  trackNextQuiz('start', 'same');
  const next = {
    mode: 'creator-edit',
    finishCount: 0,
    roomCode: '',
    room: null,
    creatorName: cleanPlayerName(state.result.participant?.name || state.participantName),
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
    createKey: '',
    nextQuizFrom: 'same',
    groupFrom: state.result.code || '', // どのクイズに答えたあとか（「この仲間に見せる」を押したときだけ使う）
    error: '',
  };
  // 2026-12-22：1問も答えていない下書き（一度「私のことも当ててみて」を押して戻ったときなど）は、確かめずに置きかえる（③7 と同じ決まり）。
  // 前は2回目に押すと、空の下書きを「途中から再開」か「削除」か選ぶ画面で止まっていた。
  const saved = creatorDraft();
  if (saved && !draftHasWork(saved) && saved.answers.every((answer) => answer == null)) removeStorage(CREATOR_DRAFT_KEY);
  if (creatorDraft()) {
    pendingRoleSwap = next;
    moveAddress(`${languagePrefix}/challenge`, { push: true });
    setState({ ...next, mode: 'create', cards: [] });
    return;
  }
  beginRoleSwap(next);
}

function beginRoleSwap(next) {
  pendingRoleSwap = null;
  // 結果から直に来たときだけ履歴を足す（下書きを消してから続けるときは、もう足してある）
  moveAddress(`${languagePrefix}/challenge?role=swap`, { push: Boolean(state.result) });
  saveCreatorDraft(next);
  setState(next);
}

// 2026-12-22：結果の「新しいお題で作る」は、答えたときの名前を引き継いで1問目から始める（トップの「作る」と同じ仕組み）。
// 前はもう一度名前を入れる画面を通っていた。別のタブで開くとき・一時保存が使えないときは、今までどおり名前を入れる画面が開く。
function startFreshQuiz(event) {
  const name = cleanPlayerName(state.result?.participant?.name || state.participantName);
  trackNextQuiz('start', 'fresh');
  if (!name || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  try {
    sessionStorage.setItem('watachan:creator-quick-start:v1', JSON.stringify({ mode: 'challenge', name, from: 'fresh', group: state.result?.code || '', createdAt: Date.now() }));
  } catch { /* 名前は次の画面で入れてもらう */ }
}
