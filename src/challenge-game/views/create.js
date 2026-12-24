// クイズの画面：作る画面（開始・問題を選ぶ・問題を直す・途中で完成）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { personalQuestionCopy } from '../../i18n/personal-question-copy.js';
import { personalAutosaveCopy } from '../../i18n/personal-question-autosave-copy.js';
import { answeredQuestionCount, answerGapBeforeLater } from '../../challenge/length.js';
import { boardCopy } from '../../i18n/challenge-board-copy.js';
import { challengeCompletionCopy, challengeGapCopy } from '../../i18n/challenge-completion-copy.js';
import { challengeStartCopy } from '../../i18n/challenge-start-copy.js';
import { questionReportCopy } from '../../i18n/question-report-copy.js';
import { generalConsentHtml, jaPhraseHtml } from '../../i18n/question-consent-copy.js';
import { questionPackBySlug, questionPackCards, packStartPlan } from '../../challenge/packs.js';
import { seasonalCard } from '../../challenge/seasonal-packs.js';
import { QUESTION_PUBLICATION_NOTICE, QUESTION_REVIEW_CRITERIA } from '../../questions/safety.js';
import { renderNotebookQuestionCard } from '../../challenge/question-card.js';
import { localizedQuestionCard } from '../../i18n/display-copy.js';
import { isEnglish, currentLocale, translateText } from '../../i18n/runtime.js';
import { COLORS, COLOR_NAMES, QUESTION_COUNT, allCards, preferredCardId, preferredPackSlug, state, questionCatalogReady } from '../../../challenge_game.js';
import { creatorDraft, earlierDrafts, manageHistory, manageUrl } from '../storage.js';
import { escapeHtml } from '../copy.js';
import { nameErrorAttributes, nameFieldError, shell, errorView } from './common.js';
import { personalStatusView, personalConsentView, personalLibraryView } from './personal.js';
import { boardLaterListView } from './board.js';

export { creatorEditView, createStartView, progressDots };

function finishEarlyControls() {
  const count = answeredQuestionCount(state.cards, state.answers);
  const copy = challengeCompletionCopy(currentLocale, count, state.cards.length);
  // 2026-11-22（Gemini 見直し6）：途中に未回答があり、その後ろに答えた問題があるときは、完成で後ろを消さない（その番号の答えを選んでもらう）
  const gap = answerGapBeforeLater(state.cards, state.answers);
  const help = gap >= 0 ? challengeGapCopy(currentLocale, gap + 1) : copy.help;
  return `<button class="challenge-secondary" data-action="finish-early" aria-describedby="challenge-finish-help" ${!count || gap >= 0 || state.loading ? 'disabled' : ''}>${escapeHtml(copy.label)}</button>
    <p class="challenge-note" id="challenge-finish-help" data-testid="challenge-finish-help">${escapeHtml(help)}</p>`;
}

// 2026-12-24（改善案2・本人 OK）：3問目・5問目に答えた直後だけ、色ボタンのすぐ下に「ここで完成して送れる」ことを大きく出す。
// いつもの「この◯問でクイズを完成」（下の白いボタン）と、確かめの画面はそのまま。数は docs/player-measurement.md。
const FINISH_NUDGE_AT = [3, 5];
function finishNudge() {
  const count = answeredQuestionCount(state.cards, state.answers);
  if (!FINISH_NUDGE_AT.includes(count) || state.questionIndex !== count || count >= state.cards.length || state.loading
    || answerGapBeforeLater(state.cards, state.answers) >= 0) return '';
  const lead = currentLocale === 'ja'
    ? `<p style="margin:0 0 8px;font-weight:900;line-height:1.5"><span style="display:inline-block">${count}問できました。</span><span style="display:inline-block">ここで完成して送れます。</span></p>` : '';
  const note = currentLocale === 'ja'
    ? '<p style="margin:8px 0 0;font-size:13px;line-height:1.5"><span style="display:inline-block">短いクイズは、</span><span style="display:inline-block">友だちもすぐ答えられます。</span></p>' : '';
  return `<div data-testid="finish-nudge" style="margin:4px 0 14px;padding:12px 14px;background:#FFF1A8;color:#191919;border:3px solid #191919;border-radius:14px;text-align:center">
        ${lead}<button class="challenge-primary" data-action="finish-now" style="margin:0">${escapeHtml(challengeCompletionCopy(currentLocale, count, state.cards.length).label)}</button>${note}
      </div>`;
}

function finishConfirmationView() {
  const count = answeredQuestionCount(state.cards, state.answers);
  const copy = challengeCompletionCopy(currentLocale, count, state.cards.length);
  return shell('QUIZ MAKER', copy.label, '',
    `<section class="challenge-panel" data-testid="finish-quiz-confirmation">
      <p>${escapeHtml(copy.help)}</p>
      <button class="challenge-primary" data-action="confirm-finish" ${!count || state.loading ? 'disabled' : ''}>${escapeHtml(copy.label)}</button>
      <button class="challenge-secondary" data-action="cancel-finish">${escapeHtml(translateText('キャンセル'))}</button>
    </section>`);
}

function creatorEditView() {
  if (state.personalView) return personalLibraryView();
  if (state.finishCount) return finishConfirmationView();
  const card = state.cards[state.questionIndex];
  if (!card) return errorView();
  if (state.editingQuestion) return creatorQuestionEditView(card);
  const selected = state.answers[state.questionIndex];
  return shell(
    'QUIZ MAKER',
    `${state.creatorName}さんのクイズを作成`,
    '自分の答えを1つ選ぶと、その問題がクイズに追加されて次へ進みます。',
    `<section class="challenge-question-wrap challenge-builder" data-testid="challenge-question-editor">
      <div class="challenge-progress" aria-label="${state.questionIndex + 1}問目、全${state.cards.length}問">
        ${progressDots('builder')}
      </div>
      <article class="challenge-card challenge-builder-card notebook-question-card" data-testid="challenge-builder-paper-card">
        <div class="challenge-q-number notebook-card-counter">Q${state.questionIndex + 1}/${state.cards.length}</div>
        <h2 class="notebook-card-accessible-title">${escapeHtml(translateText(card.title))}</h2>
        ${renderNotebookQuestionCard(localizedQuestionCard(card, translateText), { answerAction: 'builder-answer', locale: currentLocale })}
      </article>
      <div class="challenge-answer-pad challenge-builder-answer-pad" data-testid="challenge-builder-answer-pad">
        <div class="challenge-answer-pad-heading">
          <span>自分の正解</span>
          <small>タップでドットの色を選択</small>
        </div>
        <div class="challenge-color-choices">
          ${card.choices.map((choice, index) => `
            <button
              type="button"
              data-action="builder-answer"
              data-choice="${index}"
              class="challenge-color-choice ${selected === index ? 'is-selected' : ''}"
              aria-label="${escapeHtml(choice)}を正解に選ぶ"
            >
              <i style="background:${COLORS[index]}" aria-hidden="true"></i>
              <span>${COLOR_NAMES[index]}</span>
            </button>
          `).join('')}
        </div>
        <p>ドットの色は、お題カード左側の5色と対応しています</p>
      </div>
      <p class="challenge-builder-help">色ボタンを押すと、この1問が完成します。</p>
      ${finishNudge()}
      <div class="challenge-builder-actions">
        <button class="challenge-secondary" data-action="skip-question">この問題をスキップ</button>
        <button class="challenge-secondary" data-action="edit-question">✎ 問題・選択肢を編集する</button>
      </div>
      ${finishEarlyControls()}
      <div class="challenge-builder-actions">
        <button class="challenge-secondary" data-action="custom-question">＋ 自分で問題を作る</button>
        <button class="challenge-secondary" data-action="personal-library">${escapeHtml(personalQuestionCopy(currentLocale, 'pick'))}</button>
      </div>
      ${questionReportControls(card)}
      ${card.personalSaveError ? personalStatusView() : ''}
      ${personalConsentView(card)}
      <label class="challenge-consent" ${card.personalQuestion ? 'hidden' : ''}>
        <input id="question-submit-consent" type="checkbox" ${state.questionSubmissionConsent ? 'checked' : ''}
          aria-label="このクイズを友達や他の人も使えるようにする">
        <span><b>${jaPhraseHtml(currentLocale, 'このクイズを友達や他の人も使えるようにする')}</b><br>
        <small>${generalConsentHtml(currentLocale)}<br>${jaPhraseHtml(currentLocale, QUESTION_PUBLICATION_NOTICE)}<br>${jaPhraseHtml(currentLocale, QUESTION_REVIEW_CRITERIA)}</small></span>
      </label>
      <div class="challenge-builder-footer">
        ${state.questionIndex > 0 ? '<button class="challenge-secondary" data-action="previous-builder-question">← 前の問題へ戻る</button>' : ''}
        <button class="challenge-secondary" data-action="back-create">名前入力に戻る</button>
      </div>
    </section>`,
  );
}

function creatorQuestionEditView(card) {
  const index = state.questionIndex;
  return shell(
    'EDIT QUESTION',
    `Q${index + 1}を編集する`,
    '問題文と5つの選択肢を編集してから、答えを選んでください。',
    `<section class="challenge-panel challenge-single-editor" data-testid="challenge-question-edit-form">
      <label class="challenge-label" for="builder-question">問題文</label>
      <textarea id="builder-question" data-question="${index}" maxlength="80"
        aria-label="Q${index + 1}の問題文">${escapeHtml(translateText(card.title))}</textarea>
      ${card.choices.map((choice, choiceIndex) => `<label class="challenge-option-edit">
        <b>${choiceIndex + 1}</b>
        <input data-option="${index}:${choiceIndex}" maxlength="40" value="${escapeHtml(translateText(choice))}"
          aria-label="Q${index + 1} 選択肢${choiceIndex + 1}">
      </label>`).join('')}
      <label class="challenge-consent" ${card.personalQuestion ? 'hidden' : ''}>
        <input id="question-submit-consent" type="checkbox" ${state.questionSubmissionConsent ? 'checked' : ''}
          aria-label="このクイズを友達や他の人も使えるようにする">
        <span><b>${jaPhraseHtml(currentLocale, 'このクイズを友達や他の人も使えるようにする')}</b><br>
        <small>${generalConsentHtml(currentLocale)}<br>${jaPhraseHtml(currentLocale, QUESTION_PUBLICATION_NOTICE)}<br>${jaPhraseHtml(currentLocale, QUESTION_REVIEW_CRITERIA)}</small></span>
      </label>
      ${personalConsentView(card)}
      <button class="challenge-primary" data-action="save-question-edit">この内容で問題に戻る <span>▶</span></button>
      <button class="challenge-secondary" data-action="personal-library">${escapeHtml(personalQuestionCopy(currentLocale, 'pick'))}</button>
      ${personalStatusView()}
      <p class="challenge-note" data-testid="personal-autosave-notice">${escapeHtml(personalAutosaveCopy(currentLocale, 'notice'))}</p>
      <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'privacy'))}</p>
      <p class="challenge-note">${escapeHtml(personalQuestionCopy(currentLocale, 'server'))}</p>
      <button class="challenge-secondary" data-action="cancel-question-edit">キャンセル</button>
    </section>`,
  );
}

function questionReportControls(card) {
  if (!card?.reportable || !card.managedQuestionId) return '';
  return `<div class="challenge-question-report" data-report-box>
    <label for="challenge-report-reason">不適切なお題を通報</label>
    <select id="challenge-report-reason" data-report-reason>
      <option value="personal-information">個人情報</option>
      <option value="sexual-content">性的内容</option>
      <option value="bullying">いじめ</option>
      <option value="appearance-attack">容姿攻撃</option>
      <option value="discrimination">差別表現</option>
      <option value="other">その他</option>
    </select>
    <button class="challenge-secondary" data-action="report-question" data-question-id="${escapeHtml(card.managedQuestionId)}">このお題を通報する</button>
    <small>${escapeHtml(questionReportCopy(currentLocale, 'notice'))}</small>
  </div>`;
}

function createStartView() {
  const draft = creatorDraft();
  // 2026-12-05（F1 Codex 01）：指定のお題の題名は、審査の状態を読めたあとだけ出す（読めないときは停止したお題かもしれない）
  const preferredCard = questionCatalogReady ? allCards.find((card) => card.id === preferredCardId) || seasonalCard(preferredCardId, isEnglish) : null;
  const preferredPack = questionPackBySlug(preferredPackSlug, isEnglish);
  const preferredPackQuestions = questionPackCards(allCards, preferredPackSlug, isEnglish, QUESTION_COUNT);
  const historyItems = manageHistory().slice(0, 5); // 2026-12-03 (Astra #1-5): the list shows the newest 5; older tokens stay usable until they expire
  const startCopy = challengeStartCopy(currentLocale, translateText);
  // 2026-12-03 (Astra prev #2-5): the first heading says what this page does (make a quiz); the catchphrase stays in the top bar.
  return shell(
    'わたし理解度診断',
    'みんなに挑戦してもらうクイズを作る',
    startCopy.intro.replace('1〜10問', '1〜\u206010問'), // 「1〜」と「10問」の間で折らない（2026-12-22）
    `<nav class="challenge-feature-nav" aria-label="挑戦モードのメニュー">
      <a href="/challenge/library">お題ライブラリ</a>
      ${historyItems.length === 1 ? `<a href="${manageUrl(historyItems[0].code)}">主催者用回答管理</a>` : ''}
    </nav>
    ${boardLaterListView()}
    ${historyItems.length > 1 ? `<details class="challenge-panel challenge-manage-history" data-testid="manage-history"><summary>主催者用回答管理</summary><ul>${historyItems.map((item) => `<li><a href="${manageUrl(item.code)}"><span data-user-copy>${escapeHtml(item.creatorName || '')}</span> <small>${escapeHtml(new Date(Number(item.updatedAt) || Date.now()).toLocaleString(document.documentElement.lang || 'ja', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</small></a></li>`).join('')}</ul></details>` : ''}
    ${draft ? `<section class="challenge-panel challenge-resume" data-testid="creator-resume">
      <span class="challenge-section-label">途中保存あり</span>
      <h2>${escapeHtml(draft.creatorName)}さんのクイズ</h2>
      <p>Q${Math.min(Number(draft.questionIndex) + 1, draft.cards.length)}/${draft.cards.length}から再開できます。この端末だけに保存されています。</p>
      <div class="challenge-button-row">
        <button class="challenge-primary" data-action="resume-create">途中から再開</button>
        <button class="challenge-secondary" data-action="delete-draft">削除</button>
      </div>
    </section>` : ''}
    ${earlierDrafts().map((item, index) => `<section class="challenge-panel challenge-resume" data-testid="creator-resume-earlier">
      <span class="challenge-section-label">途中保存あり</span>
      <h2>${escapeHtml(item.creatorName)}さんのクイズ</h2>
      <p>Q${Math.min(Number(item.questionIndex) + 1, item.cards.length)}/${item.cards.length}から再開できます。この端末だけに保存されています。</p>
      <div class="challenge-button-row">
        <button class="challenge-secondary" data-action="resume-earlier" data-index="${index}">途中から再開</button>
        <button class="challenge-secondary" data-action="delete-earlier" data-index="${index}">削除</button>
      </div>
    </section>`).join('')}
    <section class="challenge-panel">
      <h2>あなたのクイズを作る</h2>
      <ol class="challenge-steps">
        <li>${escapeHtml(startCopy.step)}</li>
        <li>専用URL・QRコードを共有</li>
        <li>${escapeHtml(boardCopy(currentLocale, 'notice'))}</li>
      </ol>
      ${preferredCard ? `<div class="challenge-selected-question">
        <b>選んだお題を必ず入れます</b>
        <span>${escapeHtml(preferredCard.title)}</span>
      </div>` : ''}
      ${preferredPack ? `<div class="challenge-selected-question" data-testid="selected-question-pack">
        <b>選んだ10問パック</b>
        <span>${escapeHtml(preferredPack.title)}</span>
        <small>${({
          // 2026-12-04（Astra 見直し10）：開始の処理と同じ決まり（packStartPlan）で案内する
          full: 'このパックの10問を順番に使います。問題・選択肢はあとから編集できます。',
          fill: 'このパックの一部のお題は見直し中のため、ほかのお題を足して10問にします。問題・選択肢はあとから編集できます。',
          unavailable: '現在使える問題が10問に満たないため、このパックは利用できません。',
        })[packStartPlan(preferredPackQuestions.length, allCards.length, QUESTION_COUNT)]}</small>
      </div>` : ''}
      <label class="challenge-label" for="creator-name">出題者の名前（12文字まで）</label>
      <input id="creator-name" class="challenge-input" maxlength="12" autocomplete="nickname"
        placeholder="例：ちあき" value="${escapeHtml(state.creatorName)}"${nameErrorAttributes('creator-name')}>
      ${nameFieldError('creator-name')}
      <button class="challenge-primary" data-action="start-create">${escapeHtml(translateText('クイズを作る'))} <span>▶</span></button>
      <p class="challenge-note">共通のお題ライブラリから出題します。回答途中はこの端末へ自動保存されます。</p><p class="challenge-note">${escapeHtml(challengeCompletionCopy(currentLocale, 0).help)}</p>
    </section>`,
  );
}

// 2026-11-30：出題者は進み具合の点を押すと、答えた問題に戻れる（挑戦者は答えを送っているので戻れない・点は表示だけ）
function progressDots(kind) {
  return Array.from({ length: state.cards.length }, (_, index) => {
    const cls = index <= state.questionIndex ? 'is-active' : '';
    const canJump = kind && index !== state.questionIndex && (index < state.questionIndex || Number.isInteger(state.answers[index]));
    return canJump
      ? `<span class="${cls}"><button type="button" class="challenge-progress-jump" data-action="jump-question" data-kind="${kind}" data-index="${index}" aria-label="Q${index + 1}"></button></span>`
      : `<span class="${cls}"></span>`;
  }).join('');
}
