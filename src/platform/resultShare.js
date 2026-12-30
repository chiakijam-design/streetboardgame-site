import { copyText } from './share.js';
import { shareCardCopy } from './shareCardCopy.js';
import { dataUrlToBlob, saveImageBlob } from './imageSave.js';

// Outcomes describe a browser action, never a successful SNS post or chosen app.
export function whatsappShareUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// 2026-11-23（本人の指示）：シェアのリンクに「どこへ送ったか」の印を付ける（1回のシェアで何人来たかを数えるため）。
// 値は analytics.js が受け付けるものだけにする（それ以外の値だと、来た人の計測が止まる）。
const SHARE_SOURCES = { line: 'line', x: 'x', whatsapp: 'whatsapp', copy: 'copy', instagram: 'instagram', 'instagram-link': 'instagram', native: 'share', save: 'share' };
export function tagShareUrl(url, action, campaign = 'share', medium = 'social') {
  try {
    const tagged = new URL(url);
    tagged.searchParams.set('utm_source', SHARE_SOURCES[action] || 'share');
    tagged.searchParams.set('utm_medium', medium === 'qr' ? 'qr' : 'social');
    tagged.searchParams.set('utm_campaign', /^[A-Za-z0-9_.-]{1,60}$/.test(campaign) ? campaign : 'share');
    return tagged.toString();
  } catch { return url; }
}
export function tagSharePayload(payload, action) {
  if (!payload?.url) return payload;
  const tagged = tagShareUrl(payload.url, action, payload.campaign || 'share');
  const swap = (value) => (typeof value === 'string' ? value.split(payload.url).join(tagged) : value);
  return { ...payload, url: tagged, text: swap(payload.text), caption: swap(payload.caption) };
}

export function resultSocialUrl(action, text) {
  if (action === 'whatsapp') return whatsappShareUrl(text);
  if (action === 'line') return `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
  if (action === 'x') return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
  throw new Error('unsupported-share-action');
}

export async function shareResult({ src, filename, title, text, url }, {
  navigatorRef = globalThis.navigator, windowRef = globalThis.window, FileRef = globalThis.File,
} = {}) {
  if (!windowRef?.isSecureContext || typeof navigatorRef?.share !== 'function'
    || navigatorRef.userActivation?.isActive === false) return 'unavailable';
  const link = { title, text, url };
  let payload = link;
  try {
    if (src && FileRef && typeof navigatorRef.canShare === 'function') {
      const file = new FileRef([dataUrlToBlob(src)], filename, { type: 'image/png' });
      // Check files specifically, then the combined payload. Keep the URL even
      // when the receiving application ignores text alongside an attachment.
      const combined = { ...link, files: [file] };
      if (navigatorRef.canShare({ files: [file] }) && navigatorRef.canShare(combined)) payload = combined;
    }
  } catch { /* Bad/unavailable image: the existing link remains shareable. */ }
  try {
    // No fetch, board update or font wait before this call: preserve the click.
    await navigatorRef.share(payload);
    return payload.files ? 'handed-off-image' : 'handed-off-link';
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled';
    // A second share call may lack user activation; offer explicit copy/save.
    return 'unavailable';
  }
}

const SHARE_ICONS = {
  native: '<circle cx="8" cy="16" r="3"/><circle cx="24" cy="7" r="3"/><circle cx="24" cy="25" r="3"/><path d="m11 14 10-5m-10 9 10 5"/>',
  copy: '<rect x="12" y="5" width="14" height="17" rx="4"/><path d="M9 11H7a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-1"/>',
  save: '<path d="M16 4v16m-6-6 6 6 6-6M5 23v5h22v-5"/>',
  x: '<path d="M6 5h6l14 22h-6L6 5Zm1 22L25 5"/>',
  line: '<path d="M27 14c0 6-5 10-11 10h-3l-6 3 1-6c-3-2-4-4-4-7C4 8 9 4 16 4s11 4 11 10Z"/><path d="M9 11v7h3m2-7v7m3-7v7m0-7 4 7v-7m3 0h3m-3 0v7h3m-3-3h2" stroke-width="1.3"/>',
  whatsapp: '<path d="M27 15a12 12 0 0 1-18 10l-6 2 2-6A12 12 0 1 1 27 15Z"/><path d="m10 9 3 4-2 2c2 3 3 4 6 5l2-3 4 2c0 5-4 5-8 3-5-2-9-8-5-13Z"/>',
  instagram: '<rect x="4" y="4" width="24" height="24" rx="7"/><circle cx="16" cy="16" r="6"/><circle cx="23" cy="9" r="1"/>',
};
// 2026-11-30 に上位3つ＋「ほかの方法」にしたが、2026-12-09 本人の指示で元の並びに戻した（RESULT_SHARE_PRIMARY は呼ぶ側のために残す・使わない）。
export const RESULT_SHARE_ACTIONS = ['native', 'line', 'copy', 'save', 'x', 'whatsapp', 'instagram-link', 'instagram'];
export const RESULT_SHARE_PRIMARY = Object.freeze({
  result: Object.freeze(['native', 'line', 'save']),
  invite: Object.freeze(['line', 'copy', 'native']),
});
export function resultShareMarkup({ translate, escape, locale = 'ja', ready = true, saveAction = 'save-result-image', nativeLabel = '結果を共有', nativeHint = '参加URLを友達へ送る', showNativeHint = false, saveLabel = '結果画像を保存', primary = RESULT_SHARE_PRIMARY.result }) {
  const t = (text) => escape(translate(text));
  const copy = shareCardCopy(locale);
  const card = (action, label, hint, icon, attributes = '', arrow = false, accessibleLabel = label) => `<button type="button" class="share-card" data-result-share="${action}" aria-label="${t(accessibleLabel)}" aria-describedby="result-share-${action}-hint" ${attributes}>
    <span class="share-card-icon" aria-hidden="true"><svg viewBox="0 0 32 32">${SHARE_ICONS[icon]}</svg></span>
    <span class="share-card-copy"><strong>${t(label)}</strong><small id="result-share-${action}-hint">${t(hint)}</small></span>
    ${arrow ? '<span class="share-card-arrow" aria-hidden="true">›</span>' : ''}
  </button>`;
  const cards = {
    native: (arrow) => card('native', nativeLabel, nativeHint, 'native', '', arrow),
    copy: (arrow) => card('copy', 'リンクをコピー', '参加URLをクリップボードへ', 'copy', '', arrow),
    save: (arrow) => card('save', saveLabel, copy.saveHint, 'save', `data-action="${saveAction}" ${ready ? '' : 'disabled'}`, arrow),
    x: (arrow) => card('x', 'X', '参加URLつきで投稿', 'x', 'data-action="share-result-x"', arrow),
    line: (arrow) => card('line', 'LINE', '参加URLを友達へ送る', 'line', 'data-action="share-result-line"', arrow),
    whatsapp: (arrow) => card('whatsapp', 'WhatsApp', '参加URLを友達へ送る', 'whatsapp', '', arrow),
    'instagram-link': (arrow) => card('instagram-link', 'Instagram', 'リンクをコピーして投稿', 'instagram', '', arrow, `Instagram: ${translate('リンクをコピー')}`),
    instagram: (arrow) => card('instagram', 'ストーリー用：画像を保存＋リンクをコピー', copy.saveHint, 'instagram', `data-action="share-result-instagram" ${ready ? '' : 'disabled'}`, arrow),
  };
  // 2026-11-30：参加URLの見出しは「 · 」の区切りでだけ改行する（「スト｜ーリー」のような語の途中の改行を出さない）。
  // 区切りの「 ·」は前の語に付け、行の先頭に来ないようにする。文字は今までと同じ。
  const summaryParts = [translate('参加URL'), ...String(translate(copy.imageSummary)).split(' · ')];
  const fallbackSummary = summaryParts.map((part, index) => `<span class="share-summary-part">${escape(part)}${index < summaryParts.length - 1 ? ' ·' : ''}</span>`).join(' ');
  // 2026-12-09（本人「共有画面を元に戻して。共有が減ってるのはこれじゃないの」）：11/30 の「上位3つを大きく・残りを『ほかの方法』に折りたたむ」（#80）をやめ、
  // その前の並び（端末の共有を大きく → コピー・保存 → X・LINE・WhatsApp・Instagram → ストーリー用）に戻す。結果の画面・主催者の画面の両方。
  // primary（上に出す3つ）は受け取るが使わない（呼ぶ側はそのまま）。data-result-share の値・data-action・押したときの動き・計測は変えない。
  return `<div data-result-share-controls data-result-share-locale="${escape(locale)}"${showNativeHint ? ' data-native-hint-visible' : ''}>
    ${cards.native(true)}
    <div class="challenge-result-share-buttons" data-result-share-row>
      ${cards.copy(false)}
      ${cards.save(false)}
    </div>
    <div class="challenge-result-share-buttons" data-result-share-row data-result-share-social>
      ${cards.x(false)}
      ${cards.line(false)}
      ${cards.whatsapp(false)}
      ${cards['instagram-link'](false)}
    </div>
    ${cards.instagram(true)}
    <details data-result-share-fallback><summary>${fallbackSummary}</summary>
      <input type="text" readonly dir="ltr" aria-label="${t('参加URL')}" data-result-share-url>
      <p>${t('共有先によって画像やリンクが届かない場合は、リンクをコピーするか画像を保存してください。')}</p>
      <p>${t('WhatsAppでは本文とリンクを共有します。画像は別途添付してください。')}</p>
      <p>${t('Instagramでは、保存した画像をストーリーに載せ、リンクスタンプに参加URLを貼り付けてください。')}</p>
    </details>
    <p role="status" aria-live="polite" data-result-share-status></p>
  </div>`;
}

let busy = null;
let releaseActive = null;
// A restored page must not retain disabled controls from a departed OS sheet.
globalThis.window?.addEventListener('pagehide', () => releaseActive?.());
// 2026-12-31：端末の共有の画面から返事が返らないブラウザで、ボタンが全部押せないまま残るのを防ぐ。
// この画面に戻った（見えた・さわった）あと、数秒たっても返事がなければ解く。後から来た返事は actionToken がちがうので数えない。
const SHARE_RETURN_MS = 3000;
let returnTimer = 0;
function releaseAfterReturn() {
  if (!busy || returnTimer || globalThis.document?.visibilityState === 'hidden') return;
  const waiting = busy;
  returnTimer = setTimeout(() => {
    returnTimer = 0;
    if (busy === waiting) releaseActive?.();
  }, SHARE_RETURN_MS);
}
for (const type of ['focus', 'pageshow', 'pointerdown', 'touchstart']) globalThis.window?.addEventListener(type, releaseAfterReturn, { passive: true });
globalThis.document?.addEventListener?.('visibilitychange', releaseAfterReturn);
export function bindResultShare(root, { getPayload, translate, beforeAction = () => true, track = () => {} }) {
  const controls = root.querySelector('[data-result-share-controls]');
  if (!controls) return;
  controls.querySelector('[data-result-share-url]').value = tagSharePayload(getPayload(), 'copy')?.url || '';
  controls.querySelectorAll('[data-result-share]').forEach((button) => button.addEventListener('click', async () => {
    if (busy) return;
    const action = button.dataset.resultShare;
    // The normal game's optional board preference is applied separately. If it
    // needs a network update, the user clicks again after that update finishes.
    if (!beforeAction()) return;
    const payload = tagSharePayload(getPayload(), action);
    if (!payload) return;
    const actionToken = {};
    busy = actionToken;
    const buttons = [...controls.querySelectorAll('button')];
    const disabled = buttons.map((item) => item.disabled);
    buttons.forEach((item) => { item.disabled = true; });
    const status = controls.querySelector('[data-result-share-status]');
    const say = (message) => { if (busy === actionToken && controls.isConnected) status.textContent = translate(message); };
    const showFallback = () => {
      if (busy === actionToken && controls.isConnected) controls.querySelector('[data-result-share-fallback]').open = true;
    };
    const record = (outcome) => { if (busy === actionToken && controls.isConnected) track(action, outcome); };
    const release = () => {
      if (busy !== actionToken) return;
      busy = null;
      releaseActive = null;
      clearTimeout(returnTimer);
      returnTimer = 0;
      if (controls.isConnected) buttons.forEach((item, index) => { item.disabled = disabled[index]; });
    };
    releaseActive = release;
    say('');
    record('pressed');
    try {
      if (action === 'native') {
        const outcome = await shareResult(payload);
        record(outcome);
        if (outcome === 'unavailable') {
          showFallback();
          say('共有先によって画像やリンクが届かない場合は、リンクをコピーするか画像を保存してください。');
        }
      } else if (action === 'instagram-link') {
        const copied = await copyText(payload.url);
        if (!copied) showFallback();
        record(copied ? 'copied' : 'failed');
        say(copied ? shareCardCopy(controls.dataset.resultShareLocale).instagramInstruction
          : 'コピーできませんでした。参加URLを長押ししてコピーしてください。');
      } else if (action === 'copy') {
        const copied = await copyText(payload.url);
        if (!copied) showFallback();
        record(copied ? 'copied' : 'failed');
        say(copied ? 'コピーしました' : 'コピーできませんでした。参加URLを長押ししてコピーしてください。');
      } else if (action === 'save' || action === 'instagram') {
        // 2026-11-27 (Codex review 11/26 #2-8): the Stories button copies the join link for the link sticker, not the caption.
        const copyAttempt = action === 'instagram' ? copyText(payload.url).catch(() => false).then((copied) => {
          record(copied ? 'copied' : 'failed');
          return copied;
        }) : null;
        // Story button: the 1080x1920 story image when available (request 5).
        const story = action === 'instagram' && payload.storySrc;
        const outcome = await saveImageBlob(dataUrlToBlob(story ? payload.storySrc : payload.src),
          story ? payload.storyFilename || payload.filename : payload.filename, payload.title);
        record(outcome === 'downloaded' ? 'download-requested' : 'handed-off-save');
        if (copyAttempt) {
          if (await copyAttempt) say('画像を保存し、参加URLをコピーしました。ストーリーに画像を載せ、リンクスタンプにURLを貼り付けてください。');
          else {
            showFallback();
            say('コピーできませんでした。参加URLを長押ししてコピーしてください。');
          }
        }
      } else {
        // Standard HTTPS destinations; installation and app routing belong to
        // the browser/OS, without visibility timers or guessed app packages.
        window.open(resultSocialUrl(action, payload.text), '_blank', 'noopener,noreferrer');
        record('open-requested');
        // 2026-12-22（見直し ③15）：アプリの中のブラウザでは開けないことがあり、開けたかどうかは画面から分からない（noopener の決まり）。
        // 数は「開くよう頼んだ」のまま、開かなかったときの次の手（リンクのコピー・画像の保存）をいつも知らせる。
        say('共有先によって画像やリンクが届かない場合は、リンクをコピーするか画像を保存してください。');
      }
    } catch (error) {
      record(error?.name === 'AbortError' ? 'cancelled' : 'failed');
      if (error?.name !== 'AbortError') showFallback();
      if (error?.name !== 'AbortError') say(action === 'save' || action === 'instagram'
        ? '画像を保存できませんでした。もう一度お試しください。'
        : '共有先によって画像やリンクが届かない場合は、リンクをコピーするか画像を保存してください。');
    } finally {
      release();
    }
  }));
}
