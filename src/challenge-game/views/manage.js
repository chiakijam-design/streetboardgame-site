// クイズの画面：管理画面（招待・答え合わせレポート・参加した人の答え）。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { personalQuestionCopy } from '../../i18n/personal-question-copy.js';
import { jaPhraseHtml, jaPhraseLabel } from '../../i18n/question-consent-copy.js';
import { challengeCopy } from '../../i18n/challenge-copy.js';
import { nextQuizCopy } from '../../i18n/next-quiz-copy.js';
import { boardLimitCopy } from '../../i18n/board-limit-copy.js';
import { resultShareMarkup, RESULT_SHARE_PRIMARY } from '../../platform/resultShare.js';
import { INVITE_SHARE_LABELS } from '../../platform/inviteShare.js';
import { buildQuestionConversationInsights } from '../../challenge/insights.js';
import { isEnglish, languagePrefix, currentLocale, translateText } from '../../i18n/runtime.js';
import { COLORS, state } from '../../../challenge_game.js';
import { escapeHtml, numberedCopy } from '../copy.js';
import { participantCountMarkup } from '../../i18n/participant-count-copy.js';
import { shell, errorView } from './common.js';
import { understandingBoard } from './board.js';
import { invitationImage, invitationKey } from '../actions/share.js';
import { groupListView, groupPanel } from './group.js';

export { manageView };

function manageView() {
  const room = state.room;
  if (!room) return errorView();
  const hasCompletedResponses = state.participants.some((participant) => participant?.submitted);
  const conversationInsights = hostConversationInsightsView(state.participants, room.cards);
  const shareLead = isEnglish
    ? `Send ${room.creatorName}'s quiz to friends.`
    : `${room.creatorName}さんの診断を友達へ送りましょう。`;
  return shell(
    'SHARE YOUR QUIZ',
    challengeCopy(currentLocale, 'send'),
    shareLead,
    `<section class="challenge-panel challenge-share-screen" data-testid="challenge-share-screen">
      ${state.cards.some(card => card.personalSaveError) ? `<p class="challenge-note" role="alert">${escapeHtml(personalQuestionCopy(currentLocale, 'failure'))}</p>` : ''}
      <div class="challenge-created-heading">
        <h2${jaPhraseLabel(currentLocale, '理解度診断ができました')}>${jaPhraseHtml(currentLocale, '理解度診断ができました')}</h2>
      </div>
      <p class="challenge-share-lead">${escapeHtml(shareLead)}</p>
      ${sharePrompt(room)}
      ${resultShareMarkup({ locale: currentLocale, translate: translateText, escape: escapeHtml,
        ready: invitationImage.key === invitationKey() && Boolean(invitationImage.src),
        nativeLabel: INVITE_SHARE_LABELS[currentLocale][0], nativeHint: INVITE_SHARE_LABELS[currentLocale][2], showNativeHint: true,
        saveLabel: INVITE_SHARE_LABELS[currentLocale][1], saveAction: 'save-invitation-image', primary: RESULT_SHARE_PRIMARY.invite })}
      ${invitationImage.key === invitationKey() && invitationImage.error ? `<p role="status">${escapeHtml(translateText('画像を保存できませんでした。もう一度お試しください。'))}</p>
      <button type="button" class="challenge-secondary" data-action="retry-invitation-image">${escapeHtml(translateText('もう一度読み込む'))}</button>` : ''}
      <div class="challenge-share-actions" aria-label="完成した理解度診断を共有・保存">
        <a class="challenge-share-action board" href="/challenge/ranking?room=${room.code}" aria-label="理解度ボードを見る">
          <span class="challenge-share-action-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M8 6h16a3 3 0 0 1 3 3v16H8a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"/><path d="M10 11h12m-12 5h12m-12 5h7"/></svg>
          </span>
          <span class="challenge-share-action-copy"><strong>理解度ボードを見る</strong><small>回答状況と結果を確認</small></span>
          <span class="challenge-share-action-arrow" aria-hidden="true">›</span>
        </a>
        <button type="button" class="challenge-share-action recent" data-action="save-recent-challenge"
          aria-label="最近作った診断へ保存">
          <span class="challenge-share-action-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M8 5.5h16a2 2 0 0 1 2 2v19l-10-5-10 5v-19a2 2 0 0 1 2-2Z"/><path d="M11 11h10"/></svg>
          </span>
          <span class="challenge-share-action-copy"><strong>最近作った診断へ保存</strong><small>この端末から開き直せる</small></span>
          <span class="challenge-share-action-arrow" aria-hidden="true">›</span>
        </button>
        <p class="challenge-recent-save-message" data-testid="recent-challenge-save-message"
          role="status" aria-live="polite"></p>
      </div>
      ${groupPanel()}
      ${understandingBoard(state.ranking, room.cards.length)}
      ${groupListView()}
      ${hasCompletedResponses ? conversationInsights : ''}
      <div class="challenge-manage-divider"><span>回答管理</span></div>
      <div class="challenge-count" data-testid="participant-count">
        ${participantCountMarkup(currentLocale, { completed: room.completedParticipants, joined: room.participantCount, limit: room.maxParticipants })}
      </div>
      ${questionSubmissionNotice()}
      <button class="challenge-secondary" data-action="refresh-manage">回答状況を更新</button>
      <p class="challenge-note">主催者用URLは回答内容を見られる秘密URLです。この端末へ保存され、30日後に無効になります。第三者へ送らないでください。</p>
    </section>
    ${hasCompletedResponses ? '' : conversationInsights}
    <section class="challenge-panel" data-testid="host-answer-management">
      <h2>参加者の回答</h2>
      ${state.participants.length ? `
        <div class="challenge-participant-list">
          ${state.participants.slice(0, state.participantsShown).map((participant) => participantDetail(participant, room.cards)).join('')}
        </div>
        ${state.participants.length > state.participantsShown ? `<button type="button" class="challenge-secondary" data-action="more-participants">${escapeHtml(boardLimitCopy(currentLocale, 'more', { rest: state.participants.length - state.participantsShown }))}</button>` : ''}
      ` : '<p class="challenge-empty">まだ参加者はいません。挑戦用URLを送って待ちましょう。</p>'}
      ${roomHasSpace(room) ? `<button type="button" class="challenge-primary" data-action="jump-invite-share">${escapeHtml(challengeCopy(currentLocale, 'send'))}<span aria-hidden="true">↑</span></button>` : ''}
      <a class="challenge-secondary" href="${languagePrefix}/challenge/library" data-testid="other-themes">${escapeHtml(nextQuizCopy(currentLocale, 'themes'))}</a>
    </section>`,
  );
}

// 2026-12-22（広がりの直し）：共有ボタンの上の一言。だれもいないうちは最初の1人（答えたあとに作った人には、クイズをくれた友達への
// 送り返し）、1人でも答えたら、まだの友達への再送をすすめる。だれに送ったかは覚えない・自動では送らない。
function roomHasSpace(room) {
  return !(Number(room.participantCount) >= Number(room.maxParticipants));
}
function sharePrompt(room) {
  if (!room.participantCount) {
    return state.nextQuizFrom
      ? `<p data-testid="first-friend-prompt">${jaPhraseHtml(currentLocale, nextQuizCopy(currentLocale, 'back'))}</p>`
      : `<p data-testid="first-friend-prompt">${escapeHtml(challengeCopy(currentLocale, 'first'))}</p>`;
  }
  return room.completedParticipants > 0 && roomHasSpace(room)
    ? `<p data-testid="resend-prompt">${jaPhraseHtml(currentLocale, nextQuizCopy(currentLocale, 'resend'))}</p>` : '';
}

function hostConversationInsightsView(participants, cards) {
  const insights = buildQuestionConversationInsights(cards, participants);
  const copy = isEnglish
    ? {
      label: 'CONVERSATION STARTERS',
      title: 'Conversation starters from the answer review',
      lead: 'Use the answer patterns to start the next conversation.',
      count: `${insights.completedCount} completed responses`,
      waiting: numberedCopy('Highlights appear after at least two people finish all 10 questions.', cards.length),
      all: numberedCopy('View counts and percentages for all 10 questions', cards.length),
      talk: 'Talk about this answer',
      correct: 'Creator’s answer',
      choiceStat: (count, total) => `${count} (${choicePercentage(count, total)})`,
      splitLabel: 'Most divided predictions',
      leastLabel: 'Fewest correct predictions',
      surpriseLabel: 'Question with the most unexpected choice',
      splitSummary: (question) => `${question.activeChoiceCount} choices received votes; the largest group had ${question.topCount}.`,
      leastSummary: (question) => `${question.correctCount} of ${question.total} predicted the creator’s answer.`,
      surpriseSummary: (question) => {
        const choice = question.card.choices[question.unexpectedChoiceIndex];
        return `The most common unexpected answer was “${choice}” with ${question.unexpectedCount}.`;
      },
    }
    : {
      label: '会話のきっかけ',
      title: '答え合わせから、会話のきっかけ',
      lead: '順位ではなく、みんなの答え合わせを次の会話のきっかけに。',
      count: `${insights.completedCount}人の回答を集計`,
      waiting: numberedCopy('2人以上が10問を答え終えると、会話のきっかけになる問題を表示します。', cards.length),
      all: numberedCopy('10問すべての人数・割合を見る', cards.length),
      talk: 'この答えについて話してみよう',
      correct: '出題者の答え',
      choiceStat: (count, total) => `${count}人（${choicePercentage(count, total)}）`,
      splitLabel: '一番予想が割れた問題',
      leastLabel: '最も正解者が少なかった問題',
      surpriseLabel: '一番意外な選択肢が選ばれた問題',
      splitSummary: (question) => `${question.activeChoiceCount}つの選択肢に分かれ、最多でも${question.topCount}人でした。`,
      leastSummary: (question) => `${question.total}人中${question.correctCount}人が出題者の答えを当てました。`,
      surpriseSummary: (question) => {
        const choice = question.card.choices[question.unexpectedChoiceIndex];
        return `正解以外では「${choice}」が${question.unexpectedCount}人で最多でした。`;
      },
    };
  const highlights = [
    insights.highlights.split && {
      kind: 'split',
      label: copy.splitLabel,
      summary: copy.splitSummary(insights.highlights.split),
      question: insights.highlights.split,
    },
    insights.highlights.leastCorrect && {
      kind: 'least-correct',
      label: copy.leastLabel,
      summary: copy.leastSummary(insights.highlights.leastCorrect),
      question: insights.highlights.leastCorrect,
    },
    insights.highlights.surprising && {
      kind: 'surprising',
      label: copy.surpriseLabel,
      summary: copy.surpriseSummary(insights.highlights.surprising),
      question: insights.highlights.surprising,
    },
  ].filter(Boolean);

  return `<section class="challenge-panel challenge-conversation-insights" data-testid="host-conversation-insights">
    <span class="challenge-section-label">${copy.label}</span>
    <h2>${copy.title}</h2>
    <p class="challenge-conversation-lead">${copy.lead}</p>
    <p class="challenge-conversation-count">${copy.count}</p>
    ${highlights.length
      ? `<div class="challenge-insight-grid">
          ${highlights.map((highlight) => insightCardView(highlight, copy)).join('')}
        </div>`
      : `<p class="challenge-empty">${copy.waiting}</p>`}
    ${insights.completedCount
      ? `<details class="challenge-all-distributions">
          <summary>${copy.all}</summary>
          <div class="challenge-all-distribution-list">
            ${insights.questions.map((question) => questionDistributionView(question, copy)).join('')}
          </div>
        </details>`
      : ''}
  </section>`;
}

function insightCardView(highlight, copy) {
  const { question } = highlight;
  return `<article class="challenge-insight-card is-${highlight.kind}" data-insight-kind="${highlight.kind}">
    <span class="challenge-insight-label">${escapeHtml(highlight.label)}</span>
    <h3>Q${question.index + 1} ${escapeHtml(translateText(question.card.title))}</h3>
    <p>${escapeHtml(highlight.summary)}</p>
    ${choiceCountListView(question, copy)}
    <p class="challenge-conversation-prompt"><span aria-hidden="true">💬</span> ${copy.talk}</p>
  </article>`;
}

function questionDistributionView(question, copy) {
  return `<article class="challenge-question-distribution">
    <h3>Q${question.index + 1} ${escapeHtml(translateText(question.card.title))}</h3>
    ${choiceCountListView(question, copy)}
  </article>`;
}

function choiceCountListView(question, copy) {
  return `<ul class="challenge-choice-counts">
    ${question.card.choices.map((choice, index) => `<li class="${index === question.correctIndex ? 'is-correct' : ''}">
      <span><i style="background:${COLORS[index]}"></i>${escapeHtml(choice)}</span>
      <b>${copy.choiceStat(question.counts[index] || 0, question.total)}</b>
      ${index === question.correctIndex ? `<small>${copy.correct}</small>` : ''}
    </li>`).join('')}
  </ul>`;
}

function choicePercentage(count, total) {
  if (!total) return '0%';
  const percentage = Math.round((Number(count || 0) / Number(total)) * 1000) / 10;
  return `${Number.isInteger(percentage) ? percentage : percentage.toFixed(1)}%`;
}

function questionSubmissionNotice() {
  if (!state.questionSubmissionStatus) return '';
  const messages = {
    sending: '掲載候補のお題を運営へ送信しています。',
    sent: `掲載候補として${state.questionSubmissionCount}問を運営へ送信しました。承認されるまで公開ライブラリには追加されません。`,
    empty: '掲載候補の送信に同意しましたが、自作・編集したお題がないため送信対象はありませんでした。',
    failed: 'クイズは作成できましたが、掲載候補のお題は通信エラーで送信できませんでした。',
    blocked: 'クイズは作成できましたが、掲載候補に個人情報らしい内容を検知したため運営へ送信しませんでした。',
  };
  const retry = state.questionSubmissionStatus === 'failed'
    ? '<button class="challenge-secondary" data-action="retry-question-submit">お題候補の送信を再試行</button>'
    : '';
  return `<div class="challenge-note" role="status" data-testid="question-submission-status">
    ${escapeHtml(messages[state.questionSubmissionStatus] || '')}${retry}
  </div>`;
}

function participantDetail(participant, cards) {
  return `<details class="challenge-participant" data-participant-details="${escapeHtml(participant.id)}">
    <summary>
      <span>${escapeHtml(participant.name)}<small>${participant.rankingParticipating ? '理解度ボード掲載' : '理解度ボード非掲載'}</small></span>
      <b>${participant.submitted ? `${participant.score}/${cards.length}問` : '回答中'}</b>
    </summary>
    ${participant.submitted ? `<ol>
      ${participant.answers.map((answer, index) => `
        <li class="${answer.match ? 'is-correct' : ''}">
          <span>Q${index + 1} ${escapeHtml(translateText(cards[index].title))}</span>
          <b>${escapeHtml(cards[index].choices[answer.selected])}</b>
          <small>${answer.match ? '正解' : `正解：${escapeHtml(cards[index].choices[answer.correct])}`}</small>
        </li>
      `).join('')}
    </ol>` : `<p>${escapeHtml(numberedCopy('まだ10問の回答を終えていません。', cards.length))}</p>`}
  </details>`;
}
