// クイズの画面：問題に答える画面（参加する人）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { renderNotebookQuestionCard } from '../../challenge/question-card.js';
import { localizedQuestionCard } from '../../i18n/display-copy.js';
import { currentLocale, translateText } from '../../i18n/runtime.js';
import { COLORS, COLOR_NAMES, state } from '../../../challenge_game.js';
import { escapeHtml } from '../copy.js';
import { shell } from './common.js';
import { progressDots } from './create.js';

export { questionView };

function questionView() {
  const card = state.cards[state.questionIndex];
  const selected = state.answers[state.questionIndex];
  return shell(
    'CHALLENGE',
    `${state.room.creatorName}さんの答えを予想`,
    '出題者が選んだ答えを予想してください。',
    `<section class="challenge-question-wrap challenge-answer-screen is-participant" data-testid="participant-question">
      <div class="challenge-progress" aria-label="${state.questionIndex + 1}問目、全${state.cards.length}問">
        ${progressDots('')}
      </div>
      <p class="challenge-answer-owner" data-testid="participant-answer-owner" data-user-copy></p>
      <article class="challenge-card notebook-question-card" data-testid="challenge-paper-card">
        <div class="challenge-q-number notebook-card-counter">Q${state.questionIndex + 1}/${state.cards.length}</div>
        <h2 class="notebook-card-accessible-title">${escapeHtml(translateText(card.title))}</h2>
        ${renderNotebookQuestionCard(localizedQuestionCard(card, translateText), { answerAction: 'answer', disabled: state.answerPending, locale: currentLocale })}
      </article>
      <div class="challenge-answer-pad" data-testid="challenge-answer-pad">
        <div class="challenge-answer-pad-heading">
          <span>予想する番</span>
          <small>タップでドットの色を選択</small>
        </div>
        <div class="challenge-color-choices">
          ${card.choices.map((choice, index) => `
            <button
              type="button"
              data-action="answer"
              data-choice="${index}"
              class="challenge-color-choice ${selected === index ? 'is-selected' : ''}"
              ${state.answerPending ? 'disabled aria-busy="true"' : ''}
              aria-label="${escapeHtml(choice)}を選ぶ"
            >
              <i style="background:${COLORS[index]}" aria-hidden="true"></i>
              <span>${COLOR_NAMES[index]}</span>
            </button>
          `).join('')}
        </div>
        <p>ドットの色は、お題カード左側の5色と対応しています</p>
      </div>
      <p class="challenge-note challenge-note-on-color challenge-centered">ここまでの回答はこの端末へ自動保存されています。</p>
    </section>`,
  );
}
