// クイズの画面：問題に答える画面（作る人・参加する人）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { renderNotebookQuestionCard } from '../../challenge/question-card.js';
import { localizedQuestionCard } from '../../i18n/display-copy.js';
import { currentLocale, translateText } from '../../i18n/runtime.js';
import { COLORS, COLOR_NAMES, state } from '../../../challenge_game.js';
import { escapeHtml, numberedCopy } from '../copy.js';
import { shell } from './common.js';
import { progressDots } from './create.js';

export { questionView };

function questionView(isCreator) {
  const card = state.cards[state.questionIndex];
  const actor = isCreator ? state.creatorName : state.participantName;
  const selected = state.answers[state.questionIndex];
  return shell(
    isCreator ? 'QUIZ MAKER' : 'CHALLENGE',
    isCreator ? `${actor}さんの答えを登録` : `${state.room.creatorName}さんの答えを予想`,
    isCreator
      ? numberedCopy('選んだ答えは、挑戦者が10問すべて回答するまで公開されません。', state.cards.length)
      : '出題者が選んだ答えを予想してください。',
    `<section class="challenge-question-wrap challenge-answer-screen ${isCreator ? 'is-creator' : 'is-participant'}" data-testid="${isCreator ? 'creator-question' : 'participant-question'}">
      <div class="challenge-progress" aria-label="${state.questionIndex + 1}問目、全${state.cards.length}問">
        ${progressDots(isCreator ? 'creator' : '')}
      </div>
      ${isCreator ? '' : '<p class="challenge-answer-owner" data-testid="participant-answer-owner" data-user-copy></p>'}
      <article class="challenge-card notebook-question-card" data-testid="challenge-paper-card">
        <div class="challenge-q-number notebook-card-counter">Q${state.questionIndex + 1}/${state.cards.length}</div>
        <h2 class="notebook-card-accessible-title">${escapeHtml(translateText(card.title))}</h2>
        ${renderNotebookQuestionCard(localizedQuestionCard(card, translateText), { answerAction: 'answer', disabled: !isCreator && state.answerPending, locale: currentLocale })}
      </article>
      <div class="challenge-answer-pad" data-testid="challenge-answer-pad">
        <div class="challenge-answer-pad-heading">
          <span>${isCreator ? '本人の番' : '予想する番'}</span>
          <small>タップでドットの色を選択</small>
        </div>
        <div class="challenge-color-choices">
          ${card.choices.map((choice, index) => `
            <button
              type="button"
              data-action="answer"
              data-choice="${index}"
              class="challenge-color-choice ${selected === index ? 'is-selected' : ''}"
              ${!isCreator && state.answerPending ? 'disabled aria-busy="true"' : ''}
              aria-label="${escapeHtml(choice)}を選ぶ"
            >
              <i style="background:${COLORS[index]}" aria-hidden="true"></i>
              <span>${COLOR_NAMES[index]}</span>
            </button>
          `).join('')}
        </div>
        <p>ドットの色は、お題カード左側の5色と対応しています</p>
      </div>
      ${isCreator && state.questionIndex > 0 ? '<button class="challenge-secondary" data-action="previous-question">前の問題へ戻る</button>' : ''}
      <p class="challenge-note challenge-note-on-color challenge-centered">ここまでの回答はこの端末へ自動保存されています。</p>
    </section>`,
  );
}
