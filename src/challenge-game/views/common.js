// クイズの画面の部品：画面の外枠・読み込み中・エラー・名前の欄の注意。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { currentLocale, languagePrefix } from '../../i18n/runtime.js';
import { jaPhraseHtml, jaPhraseLabel } from '../../i18n/question-consent-copy.js';
import { state, setState } from '../../../challenge_game.js';
import { escapeHtml, errorMessage } from '../copy.js';

export { loadingView, nameErrorAttributes, nameFieldError, showNameRequired, shell, errorView };

function loadingView() {
  return '<section class="challenge-panel challenge-centered" aria-live="polite"><div class="challenge-loader"></div><p>読み込み中です…</p></section>';
}

// A missing name is also shown right under the name field, which receives
// focus, so the message is not missed on small screens (2026-11-15).
function nameErrorAttributes(id) {
  return state.error === 'name-required' ? ` aria-invalid="true" aria-describedby="${id}-error"` : '';
}

function nameFieldError(id) {
  return state.error === 'name-required'
    ? `<p class="challenge-field-error" id="${id}-error">${escapeHtml(errorMessage(state.error))}</p>`
    : '';
}

function showNameRequired(id, patch = {}) {
  setState({ ...patch, error: 'name-required' });
  const field = document.getElementById(id);
  if (field) {
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function shell(label, title, description, content) {
  return `
    <section class="challenge-hero">
      <span class="challenge-pill">${escapeHtml(label)}</span>
      <h1${jaPhraseLabel(currentLocale, title)}>${jaPhraseHtml(currentLocale, title)}</h1>
      <p>${escapeHtml(description)}</p>
    </section>
    ${state.error ? `<p class="challenge-error" role="alert">${escapeHtml(errorMessage(state.error))}</p>` : ''}
    ${content}
  `;
}

function errorView() {
  // 2026-11-27 (Codex review 11/26 #2-7): say which case it is, and leave a way to keep playing
  // (the question packs, or making one's own). A connection problem gets a reload button instead.
  const notFound = state.error === 'room-not-found';
  const knownError = notFound || ['manage-forbidden', 'participant-forbidden', 'room-full'].includes(state.error);
  const lead = notFound
    ? 'このURLのクイズは見つからないか、期限が切れています。送ってくれた人に新しいURLをもらうか、ほかのお題で遊べます。'
    : knownError ? errorMessage(state.error)
      : 'つながりにくくなっている可能性があります。少し待ってから、もう一度読み込んでください。';
  return shell(
    'ERROR',
    'クイズを開けませんでした',
    lead,
    `<section class="challenge-panel" data-testid="challenge-error-choices">
      ${knownError ? '' : '<button class="challenge-primary" type="button" data-action="reload-page">もう一度読み込む</button>'}
      <a class="${knownError ? 'challenge-primary' : 'challenge-secondary'}" href="${languagePrefix}/challenge/library">10問パックから選んで作る</a>
      <a class="challenge-secondary" href="${languagePrefix}/challenge">新しいクイズを作る</a>
    </section>`,
  );
}
