// クイズの画面：参加の画面。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { boardCopy } from '../../i18n/challenge-board-copy.js';
import { participantCountMarkup } from '../../i18n/participant-count-copy.js';
import { languagePrefix, currentLocale } from '../../i18n/runtime.js';
import { state } from '../../../challenge_game.js';
import { escapeHtml, numberedCopy } from '../copy.js';
import { nameErrorAttributes, nameFieldError, shell, errorView } from './common.js';

export { joinView };

function joinView() {
  if (!state.room) return errorView();
  const room = state.room;
  if (room.full && !state.participantToken) {
    return shell(
      'FULL',
      '参加受付は終了しました',
      `このクイズは上限の${room.maxParticipants}人に達しました。`,
      `<section class="challenge-panel" data-testid="challenge-full-choices"><a class="challenge-primary" href="${languagePrefix}/challenge/library">10問パックから選んで作る</a><a class="challenge-secondary" href="${languagePrefix}/challenge">自分も作る</a><a class="challenge-secondary" href="/challenge/ranking?room=${room.code}">理解度ボードを見る</a></section>`,
    );
  }
  return shell(
    'CHALLENGE',
    `${room.creatorName}さんからの挑戦`,
    numberedCopy('10問に答えて、出題者のことをどれだけ分かっているか確かめよう。', room.cards.length),
    `<section class="challenge-panel">
      <p class="challenge-brand-promise">相手を理解できるまで、何度でも挑戦できる</p>
      <div class="challenge-count">${participantCountMarkup(currentLocale, { completed: room.completedParticipants, limit: room.maxParticipants })}</div>
      <label class="challenge-label" for="participant-name">表示名（12文字まで）</label>
      <input id="participant-name" class="challenge-input" maxlength="12" autocomplete="nickname"
        placeholder="例：ゆう（本名は避けてください）" value="${escapeHtml(state.participantName)}"${nameErrorAttributes('participant-name')}>
      ${nameFieldError('participant-name')}
      <p class="challenge-note" data-testid="automatic-board-notice">${escapeHtml(boardCopy(currentLocale, 'notice'))}</p>
      <button class="challenge-primary" data-action="join">${escapeHtml(numberedCopy('10問の答え当てに挑戦する', room.cards.length))} <span>▶</span></button>
      <a class="challenge-secondary" href="/challenge/ranking?room=${room.code}">理解度ボードを見る</a>
      <p class="challenge-note">${escapeHtml(boardCopy(currentLocale, 'rule'))}</p>
      <p class="challenge-note">回答内容は答え合わせと主催者の回答確認に使用されます。本名・学校名など個人が特定できる名前は入力しないでください。回答途中はこの端末へ自動保存されます。</p>
    </section>`,
  );
}
