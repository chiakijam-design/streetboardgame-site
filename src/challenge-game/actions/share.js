// クイズの画面の操作：招待の URL のコピーと招待の画像。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。分け方は docs/refactor/wata-split.md。
import { challengeInvitePayload, createChallengeInviteCanvas } from '../../platform/inviteShare.js';
import { createStoryCanvas } from '../../platform/storyImage.js';
import { copyText } from '../../platform/share.js';
import { currentLocale, translateText } from '../../i18n/runtime.js';
import { RESULT_GIRL_IMAGE_SRC, state, setState, render } from '../../../challenge_game.js';
import { trackChallengeShare } from '../analytics.js';
import { loadResultImage } from '../result-image.js';

export { invitationImage, invitationKey, copyValue, prepareInvitationImage, retryInvitationImage };

let invitationImage = { key: '', src: '', busy: false, error: false };
function invitationKey() { return state.room ? JSON.stringify([currentLocale, state.room.code, state.room.creatorName]) : ''; }

async function copyValue(button) {
  const value = button.dataset.copyValue || document.getElementById('share-url')?.value || '';
  const copied = await copyText(value);
  if (copied) {
    button.textContent = 'コピーしました';
    trackChallengeShare('copy', button.dataset.action === 'copy-ranking'
      ? 'challenge_board'
      : 'challenge_invite');
    return;
  }
  setState({ error: 'copy-failed' });
  // 2026-11-21 (Codex review #8): screens without the URL field (e.g. the board) show a read-only
  // copy of the URL next to the button, so the "long-press the URL field" advice can be followed.
  let input = document.getElementById('share-url');
  if (!input && value) {
    const again = [...document.querySelectorAll('[data-copy-value]')].find((item) => item.dataset.copyValue === value);
    if (again) {
      input = document.createElement('input');
      input.id = 'share-url-fallback';
      input.className = 'challenge-input';
      input.readOnly = true;
      input.value = value;
      input.setAttribute('aria-label', 'URL');
      again.after(input);
    }
  }
  input?.focus();
  input?.select();
}

// 2026-12-04（Astra 見直し16）：招待画像の作成に失敗したら、押したときだけ同じ部屋で作り直す（自動では作り直さない）。
function retryInvitationImage() {
  if (state.mode !== 'manage' || !state.room || invitationImage.busy || !invitationImage.error) return;
  prepareInvitationImage();
  render();
}

async function prepareInvitationImage() {
  const key = invitationKey();
  const room = { code: state.room.code, creatorName: state.room.creatorName, cards: state.room.cards };
  const image = invitationImage = { key, src: '', busy: true, error: false };
  try {
    await document.fonts?.ready?.catch(() => {});
    const girlImage = await loadResultImage(RESULT_GIRL_IMAGE_SRC);
    const payload = challengeInvitePayload({ origin: location.origin, locale: currentLocale, room, translate: translateText });
    const canvas = await createChallengeInviteCanvas({ payload, creatorName: room.creatorName,
      locale: currentLocale, translate: translateText, girlImage, questionCount: room.cards.length });
    image.src = canvas.toDataURL('image/png');
    // The story image is optional: without it the story button saves the regular image.
    try { image.storySrc = createStoryCanvas(canvas, { locale: currentLocale, direction: document.documentElement.dir || 'ltr', crop: { x: 64, y: 48, width: 952, height: 1254 } }).toDataURL('image/png'); } catch { image.storySrc = ''; }
  } catch { image.error = true; }
  image.busy = false;
  if (state.mode === 'manage' && invitationImage === image && invitationKey() === key) render();
}
