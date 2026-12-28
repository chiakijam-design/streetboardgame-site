// クイズの画面：結果カードの絵（canvas）と、共有に渡すもの。
// 2026-12-04（作り直し W2）：challenge_game.js から中身を変えずに移した。
import { resultQrCta, shareHashtag } from '../i18n/qr-cta-copy.js';
import { isPerfectResult } from '../challenge/perfect.js';
import { themeForCards } from '../challenge/theme-packs.js';
import { createStoryCanvas } from '../platform/storyImage.js';
import { wrapLocalizedText } from '../i18n/display-copy.js';
import { resultScoreLabel } from '../i18n/result-label-copy.js';
import { isEnglish, languagePrefix, currentLocale, translateText, protectUserCopy } from '../i18n/runtime.js';
import { localizedCanvasContext } from '../i18n/canvas-copy.js';
import { loadQRCode } from '../platform/qr-loader.js';
import { RESULT_GIRL_IMAGE_SRC, RESULT_QR_IMAGE_SRC, state, setState } from '../../challenge_game.js';
import { numberedCopy, localizedResultTier, resultShareText } from './copy.js';
import { trackDailyResultAction } from './analytics.js';

export { loadResultImage, prepareResultImage, resultSharePayload };

// 結果画像（幅1080）の中の QR の大きさ。前は92で、スマホの画面では約6mmしかなかった。
const RESULT_QR_SIZE = 180;

function loadResultImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function resultRoundRect(context, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.arcTo(x + width, y, x + width, y + height, safeRadius);
  context.arcTo(x + width, y + height, x, y + height, safeRadius);
  context.arcTo(x, y + height, x, y, safeRadius);
  context.arcTo(x, y, x + width, y, safeRadius);
  context.closePath();
}

function splitResultText(text, maxLength = 18, maxLines = 3) {
  const value = translateText(String(text || ''));
  if (!value) return [];
  if (!['ja', 'en'].includes(currentLocale)) return wrapLocalizedText(value, currentLocale, maxLines);
  const lines = [];
  value.split('\n').forEach((paragraph) => {
    const graphemes = typeof Intl.Segmenter === 'function'
      ? [...new Intl.Segmenter(currentLocale, { granularity: 'grapheme' }).segment(paragraph)].map((part) => part.segment)
      : Array.from(paragraph);
    const length = currentLocale === 'ja' || currentLocale === 'en' ? maxLength : Math.max(maxLength, Math.ceil(graphemes.length / maxLines));
    for (let index = 0; index < graphemes.length; index += length) {
      lines.push(graphemes.slice(index, index + length).join(''));
    }
  });
  return lines.slice(0, maxLines);
}

function wrapEnglishLines(context, text, maxWidth, maxLines) {
  const lines = [];
  String(text || '').split('\n').forEach((paragraph) => {
    let line = '';
    paragraph.split(/\s+/).filter(Boolean).forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    });
    if (line) lines.push(line);
  });
  return lines.slice(0, maxLines);
}

function drawResultLines(context, lines, x, y, lineHeight, maxWidth) {
  lines.forEach((line, index) => maxWidth === undefined
    ? context.fillText(line, x, y + index * lineHeight)
    : context.fillText(line, x, y + index * lineHeight, maxWidth));
}

async function createChallengeResultCanvas(result) {
  await document.fonts?.ready?.catch(() => {});
  // 2026-11-21 (Codex review #5): the QR on the result image opens this quiz's public join URL
  // (never the management URL), so people who see the image can try the same questions.
  // 2026-11-23（本人の指示）：結果の画像の QR から来た人も数えられるように印を付ける
  // 2026-12-22（見直し ③24）：住所が長いと1マスが細かくなって読みにくいので、QR には短い住所（/q/部屋の番号）を入れる。
  // その住所が、今までと同じ印（utm_source=share・utm_medium=qr・utm_campaign=result_image）を付けて参加のページへ送る（src/worker/redirects.js の resultQrRedirect）。
  const joinUrl = `${location.origin}${languagePrefix}/q/${encodeURIComponent(result.code || '')}`;
  const roomQr = async () => {
    if (!result.code) return loadResultImage(RESULT_QR_IMAGE_SRC);
    // 2026-12-04（Astra 見直し15）：この部屋の QR を作れないときは、サイト共通の QR（同じクイズに戻れない）で代用しない。
    // 失敗として「結果画像を作成できませんでした。ページを再読み込みしてください。」を出す（参加リンクのコピー・共有はそのまま使える）。
    const qr = document.createElement('canvas');
    const QRCode = await loadQRCode();
    await QRCode.toCanvas(qr, joinUrl, { width: RESULT_QR_SIZE * 2, margin: 1, errorCorrectionLevel: 'M' });
    return qr;
  };
  const [girlImage, qrImage] = await Promise.all([
    loadResultImage(RESULT_GIRL_IMAGE_SRC),
    roomQr(),
  ]);
  const tier = localizedResultTier(result);
  const participantName = String(result.participant?.name || (isEnglish ? 'Player' : '回答者'));
  const theme = currentLocale === 'ja' ? themeForCards(result.answers.map(({ card }) => card)) : null; // 2026-12-24（改善案7）：○○編で作ったクイズ
  const creatorName = String(result.creatorName || (isEnglish ? 'Creator' : '出題者'));
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  protectUserCopy([participantName, creatorName]);
  const context = currentLocale === 'ja' || currentLocale === 'en' ? canvas.getContext('2d')
    : localizedCanvasContext(canvas.getContext('2d'), translateText, document.documentElement.dir);

  context.fillStyle = '#ec4683';
  if (tier.perfect) {
    const gold = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gold.addColorStop(0, '#fff3a8');
    gold.addColorStop(0.45, '#f7b500');
    gold.addColorStop(1, '#b8860b');
    context.fillStyle = gold;
  }
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = '#191919';
  resultRoundRect(context, 68, 50, 944, 1250, 42);
  context.fill();

  context.fillStyle = '#ffffff';
  resultRoundRect(context, 88, 70, 904, 1210, 34);
  context.fill();

  context.fillStyle = '#191919';
  resultRoundRect(context, 88, 70, 904, 132, 34);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = '900 22px "Noto Sans JP", sans-serif';
  context.textAlign = 'left';
  context.fillText(isEnglish ? 'KNOW ME QUIZ' : `わたし理解度診断${theme ? ` ${theme.name}` : ''}`, 132, 112);
  context.font = '700 25px "Noto Sans JP", sans-serif';
  context.fillText(isEnglish ? `How well do you know ${creatorName}?` : theme?.question || '私のこと、ちゃんと分かってるよね？', 132, 151);
  context.font = '700 19px "Noto Sans JP", sans-serif';
  context.fillStyle = '#ffe26b';
  context.fillText(numberedCopy(isEnglish ? '10 questions made for conversation.' : '当てるより、話すための10問。', result.answers.length), 132, 184);

  context.fillStyle = tier.tagBg;
  resultRoundRect(context, 760, 92, 176, 50, 25);
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 4;
  resultRoundRect(context, 760, 92, 176, 50, 25);
  context.stroke();
  context.fillStyle = tier.tagColor;
  context.font = '900 21px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  // 日英以外は訳した札の長さがまちまちなので、枠の中に収める
  if (['ja', 'en'].includes(currentLocale)) context.fillText(tier.tag, 848, 125);
  else context.fillText(tier.tag, 848, 125, 152);

  context.fillStyle = '#fff8f1';
  resultRoundRect(context, 140, 248, 800, 344, 30);
  context.fill();
  context.strokeStyle = tier.perfect ? '#d4a017' : '#ec4683';
  context.setLineDash([18, 16]);
  context.lineWidth = 6;
  resultRoundRect(context, 140, 248, 800, 344, 30);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = tier.perfect ? '#a87400' : '#ec4683';
  context.font = '700 31px "Noto Sans JP", sans-serif';
  context.textAlign = 'left';
  // 2026-12-28：日英以外は、その言語の言い方で出す（英語の「○○ on」のままだった）。名前の入った行なので、このあとの訳の対象から外す
  const localizedLabel = resultScoreLabel(currentLocale, participantName, creatorName);
  if (localizedLabel) protectUserCopy(localizedLabel);
  const scoreLabelLines = localizedLabel || (isEnglish
    ? [`${participantName} on`, `${creatorName}’s quiz`]
    : theme ? [`${participantName}さんの`, `${creatorName}さん`, theme.word] : [`${participantName}さんの`, `${creatorName}さん理解度`]);
  drawResultLines(context, scoreLabelLines, 202, theme ? 298 : 326, theme ? 40 : 42, 420);

  context.shadowColor = '#191919';
  context.shadowOffsetX = 8;
  context.shadowOffsetY = 8;
  context.font = '900 116px "Noto Sans JP", sans-serif';
  context.fillText(`${result.score}/${result.answers.length}`, 202, 500);
  context.shadowOffsetX = 0;
  context.shadowOffsetY = 0;

  context.fillStyle = '#ffe36f';
  resultRoundRect(context, 210, 514, 148, 50, 25);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 4;
  resultRoundRect(context, 210, 514, 148, 50, 25);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 24px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  context.fillText(isEnglish ? 'CORRECT' : '問正解', 284, 547);

  context.fillStyle = '#55c9dd';
  context.globalAlpha = 0.18;
  context.beginPath();
  context.arc(764, 418, 128, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  if (girlImage) {
    context.save();
    context.shadowColor = 'rgba(0,0,0,.18)';
    context.shadowBlur = 18;
    context.shadowOffsetY = 10;
    context.drawImage(girlImage, 642, 286, 238, 284);
    context.restore();
  }

  context.fillStyle = '#191919';
  resultRoundRect(context, 408, 628, 264, 46, 23);
  context.fill();
  context.fillStyle = '#ffe36f';
  context.font = '900 25px "Noto Sans JP", sans-serif';
  context.textAlign = 'center';
  context.fillText(isEnglish ? 'YOUR TITLE' : '今日の称号', 540, 660);

  context.fillStyle = tier.perfect ? '#a87400' : '#ec4683';
  // English titles wrap between words (e.g. "King of <long name>"), not mid-word.
  context.font = '900 54px "Noto Sans JP", sans-serif';
  let titleLines = currentLocale === 'en' ? wrapEnglishLines(context, tier.title, 760, 2) : splitResultText(tier.title, 11, 2);
  if (currentLocale === 'en' && titleLines.length > 1) {
    context.font = '900 46px "Noto Sans JP", sans-serif';
    titleLines = wrapEnglishLines(context, tier.title, 760, 2);
  }
  context.font = `900 ${titleLines.length > 1 ? 46 : 54}px "Noto Sans JP", sans-serif`;
  drawResultLines(context, titleLines, 540, titleLines.length > 1 ? 726 : 740, 52, !['ja', 'en'].includes(currentLocale) ? 760 : undefined);

  context.fillStyle = '#ffffff';
  resultRoundRect(context, 150, 806, 780, 226, 26);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 6;
  resultRoundRect(context, 150, 806, 780, 226, 26);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 31px "Noto Sans JP", sans-serif';
  const messageLines = currentLocale === 'en' ? wrapEnglishLines(context, tier.message, 720, 4) : splitResultText(tier.message, 20, 4);
  drawResultLines(context, messageLines, 540, 860 + (4 - messageLines.length) * 23, 46, !['ja', 'en'].includes(currentLocale) ? 730 : undefined);

  context.fillStyle = '#ffe36f';
  resultRoundRect(context, 156, 1052, 768, 212, 26);
  context.fill();
  context.strokeStyle = '#191919';
  context.lineWidth = 5;
  resultRoundRect(context, 156, 1052, 768, 212, 26);
  context.stroke();
  context.fillStyle = '#191919';
  context.font = '900 28px "Noto Sans JP", sans-serif';
  // 2026-11-22（Gemini 見直し22）：結果の画像を見た友達に、QR から同じクイズに挑戦できると伝える
  context.fillText(resultQrCta(currentLocale), 436, 1120, 510);
  context.fillStyle = '#d63a75';
  context.font = '900 24px "Noto Sans JP", sans-serif';
  context.fillText(isEnglish ? 'Which answers matched?' : 'どこが当たった？', 436, 1166, 510);
  context.fillStyle = '#191919';
  context.font = '700 22px "Noto Sans JP", sans-serif';
  context.fillText(`streetboardgame.com  /  ${shareHashtag(currentLocale)}`, 436, 1212, 510);
  if (qrImage) {
    context.fillStyle = '#ffffff';
    resultRoundRect(context, 712, 1064, 188, 188, 18);
    context.fill();
    context.drawImage(qrImage, 716, 1068, RESULT_QR_SIZE, RESULT_QR_SIZE);
  }

  return canvas;
}

// 2026-12-05（F1 Codex 04）：理解度ボードを更新すると、結果は同じでも人数だけ新しい別の物に取り替わる。
// 画像を作っている間にそうなっても、同じ回答の結果なら作った画像を使う（前は「作成中」のまま止まっていた）。
function resultImageKey(result) {
  if (!result) return '';
  const { completedParticipants, ...rest } = result;
  return JSON.stringify(rest);
}

async function prepareResultImage() {
  if (!state.result || state.resultImageBusy || state.resultImageUrl) return;
  const result = state.result;
  const key = resultImageKey(result);
  state.resultImageBusy = true;
  try {
    const canvas = await createChallengeResultCanvas(result);
    // 別の回答の結果に変わったときは使わない（新しい結果を読むときに作成中の印は外れている）
    if (resultImageKey(state.result) !== key || state.mode !== 'result') return;
    const imageUrl = canvas.toDataURL('image/png');
    let storyUrl = '';
    try { storyUrl = createStoryCanvas(canvas, { locale: currentLocale, direction: document.documentElement.dir || 'ltr', background: isPerfectResult(state.result) ? 'gold' : '#ec4683', crop: { x: 68, y: 50, width: 944, height: 1250, radius: 42 } }).toDataURL('image/png'); } catch { /* optional */ }
    trackDailyResultAction('result_image_ready');
    setState({
      resultImageUrl: imageUrl,
      resultStoryUrl: storyUrl,
      resultImageBusy: false,
      resultImageError: '',
    });
  } catch (error) {
    if (resultImageKey(state.result) !== key || state.mode !== 'result') return;
    setState({
      resultImageBusy: false,
      resultImageError: '結果画像を作成できませんでした。ページを再読み込みしてください。',
    });
  }
}

function resultSharePayload() {
  return {
    src: state.resultImageUrl,
    filename: 'watachan-challenge-score.png',
    storySrc: state.resultStoryUrl,
    storyFilename: 'watachan-challenge-score-story.png',
    title: translateText(isEnglish ? 'Know Me Quiz | Score result card' : 'わたし理解度診断｜点数入り結果カード'),
    // 2026-11-21 (Codex review #5): the story text also carries the join URL (for the link sticker).
    text: resultShareText(), caption: resultShareText(),
    url: `${location.origin}${languagePrefix}/challenge?room=${state.result.code}`,
    campaign: 'result',
  };
}
