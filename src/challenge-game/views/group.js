// クイズの画面：「この仲間のクイズ」（2026-12-24 本人 OK・改善案10・日本語だけ）。
// 並ぶのは、作った人が自分で「この仲間に見せる」を押したクイズだけ。決まりは src/challenge/groups.js。
import { currentLocale } from '../../i18n/runtime.js';
import { state } from '../../../challenge_game.js';
import { groupSource, participantToken } from '../storage.js';
import { escapeHtml } from '../copy.js';

export { groupListView, groupPanel };

// 理解度ボードの下・作った人の画面・結果の画面のいちばん下のほう（「私のことも当ててみて」とシェアより下）に出す。
function groupListView() {
  if (currentLocale !== 'ja' || !state.groupQuizzes?.length) return '';
  return `<section class="challenge-panel" data-testid="group-quizzes">
    <h2>この仲間のクイズ</h2>
    <p class="challenge-note">同じクイズに答えた仲間が作りました。</p>
    <ul class="challenge-group-list">${state.groupQuizzes.map((quiz) => `<li><a class="challenge-secondary" href="/challenge?room=${encodeURIComponent(quiz.code)}"><span><b data-user-copy>${escapeHtml(quiz.creatorName)}</b>さんのクイズ</span><small>${Number(quiz.questionCount) || 10}問${participantToken(quiz.code) ? '・参加ずみ' : ''}</small></a></li>`).join('')}</ul>
  </section>`;
}

// 作った人の画面：答え終わりから作ったクイズのときだけ、仲間に見せるかを選んでもらう（押すまでは何も見えない）。
function groupPanel() {
  if (currentLocale !== 'ja') return '';
  const source = groupSource(state.roomCode);
  if (!state.groupShared && !(source && participantToken(source))) return '';
  const status = state.groupStatus === 'failed' ? '<p class="challenge-error" role="alert">うまくいきませんでした。もう一度押してください。</p>'
    : state.groupStatus === 'name' ? '<p class="challenge-error" role="alert">この名前のクイズは、仲間の一覧に並べられません。</p>' : '';
  const busy = state.groupStatus === 'sending' ? ' disabled' : '';
  return `<div class="challenge-group-panel" data-testid="group-panel">
    ${state.groupShared
      ? `<h3>この仲間の一覧に並んでいます</h3><p>クイズをくれた友達の理解度ボードから、このクイズを開けます。</p>
        <button type="button" class="challenge-secondary" data-action="group-leave"${busy}>一覧から外す</button>`
      : `<h3>この仲間にも見せる？</h3><p>クイズをくれた友達の理解度ボードに、あなたの名前とこのクイズへのリンクを並べます。同じ仲間のクイズのリンクを知っている人は、だれでも見られます。</p>
        <button type="button" class="challenge-secondary" data-action="group-share"${busy}>この仲間に見せる</button>`}
    ${status}
  </div>`;
}
