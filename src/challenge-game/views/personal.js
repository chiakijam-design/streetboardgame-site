// クイズの画面：自分のお題（作る・直す・まとめて送る）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { loadPersonalQuestions, changePersonalQuestions, personalQuestionCard, personalQuestionBatch, restorePersonalQuestion } from '../../questions/personal-library.js';
import { personalQuestionCopy } from '../../i18n/personal-question-copy.js';
import { personalHistoryCopy, personalCompactCopy } from '../../i18n/personal-question-history-copy.js';
import { personalBatchCopy } from '../../i18n/personal-question-batch-copy.js';
import { personalAutosaveCopy } from '../../i18n/personal-question-autosave-copy.js';
import { copyPlainData } from '../../core/old-browsers.js';
import { QUESTION_PUBLICATION_NOTICE, QUESTION_REVIEW_CRITERIA } from '../../questions/safety.js';
import { jaPhraseHtml } from '../../i18n/question-consent-copy.js';
import { currentLocale, translateText } from '../../i18n/runtime.js';
import { app, state, setState } from '../../../challenge_game.js';
import { saveCreatorDraft } from '../storage.js';
import { escapeHtml } from '../copy.js';
import { shell } from './common.js';
import { captureCreatorConsent, autoSaveCreatorEdit } from '../actions/creator.js';

export { personalStorage, personalStatusView, personalConsentView, personalLibraryView, bindPersonalLibrary };

let personalLibrarySnapshot = { items: [] };

const personalStorage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};

function personalStatusView() {
  const failure = state.personalError || (!state.personalView && state.cards[state.questionIndex]?.personalSaveError);
  const key = failure || state.personalMessage;
  return key ? `<p class="challenge-note" role="${failure ? 'alert' : 'status'}">${escapeHtml(personalQuestionCopy(currentLocale, key))}</p>` : '';
}

function personalConsentView(card) {
  if (!card.personalQuestion) return '';
  return `<div class="challenge-personal-consent">
    <label class="challenge-consent"><input id="personal-submit-consent" type="checkbox" ${card.personalSubmissionConsent === true ? 'checked' : ''}><span>${escapeHtml(personalQuestionCopy(currentLocale, 'submit'))}</span></label>
    <p class="challenge-note" data-personal-publication-notice>${jaPhraseHtml(currentLocale, QUESTION_PUBLICATION_NOTICE)}<br>${jaPhraseHtml(currentLocale, QUESTION_REVIEW_CRITERIA)}</p>
    <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'server'))}</p>
  </div>`;
}

function personalLibraryView() {
  const copy = key => escapeHtml(personalQuestionCopy(currentLocale, key));
  const loaded = loadPersonalQuestions(personalStorage);
  loaded.items.reverse();
  personalLibrarySnapshot = loaded;
  const item = state.personalEditor;
  const editor = state.personalView === 'edit' && item;
  const historyItem = loaded.items.find(question => question.id === state.personalHistoryId);
  const history = state.personalView === 'history';
  return shell('MY QUESTIONS', personalQuestionCopy(currentLocale, 'title'), '',
    `<section class="challenge-panel challenge-personal-library" data-testid="personal-library" data-clarity-mask="true" tabindex="-1" aria-label="${copy('title')}">
      <h2>${copy('title')}</h2>
      <p class="challenge-note">${copy('privacy')}</p><p class="challenge-note">${copy('server')}</p>
      ${!loaded.ok ? `<p role="alert">${copy('failure')}</p>` : ''}
      ${loaded.ok ? personalStatusView() : ''}
      ${history ? `<h2>${escapeHtml(personalHistoryCopy(currentLocale, 'title'))}</h2>
        <ul class="challenge-personal-list" data-testid="personal-history">${(historyItem?.history || []).map((version,index) => `<li><h3 data-user-copy>${escapeHtml(version.title)}</h3><ol data-user-copy>${version.choices.map(choice => `<li>${escapeHtml(choice)}</li>`).join('')}</ol><div class="challenge-personal-actions">
          <button class="challenge-secondary" data-personal-restore-all="${index}">${escapeHtml(personalHistoryCopy(currentLocale,'all'))}</button>
          <button class="challenge-secondary" data-personal-restore-choices="${index}">${escapeHtml(personalHistoryCopy(currentLocale,'choices'))}</button></div></li>`).join('')}</ul>
        ${!historyItem?.history.length ? `<p>${escapeHtml(personalHistoryCopy(currentLocale,'empty'))}</p>` : ''}
        <button class="challenge-secondary" data-action="personal-list">${copy('back')}</button>` : editor ? `<div class="challenge-single-editor" data-testid="personal-template-editor">
        <label class="challenge-label" for="personal-question">${escapeHtml(translateText('問題文'))}</label>
        <textarea id="personal-question" maxlength="80" data-user-copy>${escapeHtml(item.title)}</textarea>
        ${item.choices.map((choice, index) => `<label class="challenge-option-edit"><b>${index + 1}</b><input data-personal-option="${index}" maxlength="40" value="${escapeHtml(choice)}" aria-label="${index + 1}" data-user-copy></label>`).join('')}
        <p class="challenge-note">${copy('invalid')}</p>
        <button class="challenge-primary" data-action="personal-update">${escapeHtml(personalAutosaveCopy(currentLocale, 'done'))}</button>
        <button class="challenge-secondary" data-action="personal-list">${copy('back')}</button>
      </div>` : `<p class="challenge-note">${loaded.items.length}/30</p>
        <ul class="challenge-personal-list">${loaded.items.map((question, index) => `<li>
          <h2 data-user-copy><label class="challenge-personal-select"><input type="checkbox" data-personal-select="${index}" ${(state.personalSelection || []).includes(question.id) ? 'checked' : ''}><span>${escapeHtml(question.title)}</span></label></h2>
          <details data-personal-options><summary>${escapeHtml(personalCompactCopy(currentLocale,'choices'))}</summary><ol data-user-copy>${question.choices.map(choice => `<li>${escapeHtml(choice)}</li>`).join('')}</ol></details>
          <div class="challenge-personal-actions">
            <button class="challenge-primary" data-personal-use="${index}">${copy('use')}</button>
            <button class="challenge-secondary" data-personal-edit="${index}">${copy('edit')}</button>
            <button class="challenge-secondary" data-personal-history="${index}">${escapeHtml(personalCompactCopy(currentLocale,'history'))}</button>
            <button class="challenge-secondary" data-personal-delete="${index}">${copy('remove')}</button>
          </div>
        </li>`).join('')}</ul>${loaded.ok && !loaded.items.length ? `<p>${copy('empty')}</p>` : ''}
        <div class="challenge-personal-batch"><p class="challenge-note">${escapeHtml(personalBatchCopy(currentLocale,'help',{max:state.cards.length-state.questionIndex}))}</p>
        <button class="challenge-primary" data-action="personal-use-batch" ${(state.personalSelection || []).length ? '' : 'disabled'}>${escapeHtml(personalBatchCopy(currentLocale,'apply',{count:(state.personalSelection || []).length}))}</button></div>
        <button class="challenge-secondary" data-action="personal-close">${copy('back')}</button>`}
    </section>`);
}

function personalPatch(patch, focus = '[data-testid="personal-library"]') {
  setState(patch);
  requestAnimationFrame(() => {
    const target = app.querySelector(focus);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: focus === '[data-testid="personal-library"]' ? 'start' : 'nearest' });
  });
}

function personalWrite(operation) {
  const result = changePersonalQuestions(personalStorage, { ...operation, allowEviction: operation.type !== 'delete' });
  state.personalError = result.ok ? '' : ['invalid','limit'].includes(result.error) ? result.error : 'failure';
  state.personalMessage = result.ok ? 'saved' : '';
  return result;
}

function bindPersonalLibrary() {
  app.querySelector('[data-action="personal-library"]')?.addEventListener('click', () => {
    if (state.personalView) return;
    let failure = '';
    if (state.editingQuestion && autoSaveCreatorEdit()) failure = state.cards[state.questionIndex]?.personalSaveError || '';
    captureCreatorConsent();
    personalPatch({ personalView: 'list', personalSelection: [], personalError: failure, personalMessage: '' });
  });
  app.querySelector('[data-action="personal-close"]')?.addEventListener('click', () => personalPatch({ personalView: '', personalError: '', personalMessage: '' }, '[data-action="personal-library"]'));
  app.querySelector('[data-action="personal-list"]')?.addEventListener('click', () => personalPatch({ personalView: 'list', personalError: '', personalMessage: '' }));
  const loaded = state.personalView ? personalLibrarySnapshot : { items: [] };
  const remaining = state.cards.length - state.questionIndex;
  function updatePersonalSelection() {
    const selected = new Set(state.personalSelection || []);
    app.querySelectorAll('[data-personal-select]').forEach(input => { input.disabled = !input.checked && selected.size >= remaining; });
    const button = app.querySelector('[data-action="personal-use-batch"]');
    if (button) { button.disabled = selected.size === 0; button.textContent = personalBatchCopy(currentLocale,'apply',{count:selected.size}); }
  }
  app.querySelectorAll('[data-personal-select]').forEach(input => input.addEventListener('change', () => {
    const item = loaded.items[Number(input.dataset.personalSelect)]; if (!item) return;
    const selected = new Set(state.personalSelection || []);
    if (input.checked && selected.size < remaining) selected.add(item.id); else selected.delete(item.id);
    input.checked = selected.has(item.id); state.personalSelection = [...selected]; updatePersonalSelection();
  }));
  updatePersonalSelection();
  app.querySelector('[data-action="personal-use-batch"]')?.addEventListener('click', () => {
    if (state.personalView !== 'list') return;
    const selection = loaded.items.filter(item => (state.personalSelection || []).includes(item.id));
    if (!selection.length || selection.length > remaining) return;
    const batch = personalQuestionBatch(state.cards,state.answers,state.questionIndex,selection,`USR${Date.now()}`);
    const next = { ...batch, personalView:'', personalSelection:[], editingQuestion:false, editingOriginalCard:null, personalMessage:'', personalError:'', error:'' };
    saveCreatorDraft({...state,...next}); personalPatch(next,'[data-action="builder-answer"]');
  });
  for (const [attribute, action] of [['use', 'use'], ['edit','edit'], ['delete','delete'], ['history','history']]) {
    app.querySelectorAll(`[data-personal-${attribute}]`).forEach(button => button.addEventListener('click', () => {
      const item = loaded.items[Number(button.getAttribute(`data-personal-${attribute}`))];
      if (!item) return;
      if (action === 'edit') return personalPatch({ personalView: 'edit', personalEditId: item.id, personalEditor: copyPlainData(item), personalMessage: '', personalError: '' }, '#personal-question');
      if (action === 'history') return personalPatch({ personalView: 'history', personalHistoryId: item.id, personalMessage: '', personalError: '' });
      if (action === 'delete') {
        if (!window.confirm(personalQuestionCopy(currentLocale, 'confirm'))) return;
        const result = personalWrite({ type: 'delete', id: item.id });
        // Do not describe a deletion as a save.
        personalPatch({ personalMessage: '', personalError: result.ok ? '' : 'failure', personalSelection:(state.personalSelection || []).filter(id => id !== item.id) });
        return;
      }
      const cards = state.cards.slice(), answers = state.answers.slice();
      cards[state.questionIndex] = personalQuestionCard(item, `USR${Date.now()}${state.questionIndex}`);
      delete answers[state.questionIndex];
      const next = { cards, answers, personalView: '', personalMessage: '', personalError: '', editingQuestion: false, error: '' };
      saveCreatorDraft({ ...state, ...next });
      personalPatch(next, '[data-action="builder-answer"]');
    }));
  }
  for (const scope of ['all','choices']) app.querySelectorAll(`[data-personal-restore-${scope}]`).forEach(button => button.addEventListener('click', () => {
    const item = loaded.items.find(item => item.id === state.personalHistoryId);
    const version = item?.history[Number(button.getAttribute(`data-personal-restore-${scope}`))];
    if (!version) return;
    const cards = state.cards.slice(), answers = state.answers.slice();
    try {
      cards[state.questionIndex] = restorePersonalQuestion({ ...cards[state.questionIndex], title: translateText(cards[state.questionIndex].title) }, { ...version, id:item.id }, scope, `USR${Date.now()}${state.questionIndex}`);
    } catch { return personalPatch({personalError:'invalid'}); }
    delete answers[state.questionIndex];
    const next = { cards, answers, personalView:'', editingQuestion:false, editingOriginalCard:null, personalMessage:'', personalError:'', error:'' };
    saveCreatorDraft({...state,...next}); personalPatch(next,'[data-action="builder-answer"]');
  }));
  app.querySelector('[data-action="personal-update"]')?.addEventListener('click', () => {
    if (state.personalView !== 'edit') return;
    state.personalEditor = { title: app.querySelector('#personal-question').value, choices: Array.from(app.querySelectorAll('[data-personal-option]'), input => input.value) };
    const result = personalWrite({ type: 'save', id: state.personalEditId, question: state.personalEditor });
    personalPatch({ personalView: result.ok ? 'list' : 'edit' }, result.ok ? '[data-testid="personal-library"]' : '#personal-question');
  });
  app.querySelector('#personal-submit-consent')?.addEventListener('change', () => {
    captureCreatorConsent(); saveCreatorDraft(state);
  });
}
