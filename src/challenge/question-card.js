import { wrapLocalizedText } from '../i18n/display-copy.js';

const CARD_WIDTH = 756;
const CARD_HEIGHT = 1122;
const LINE_YS = [40, 113, 186, 260, 333, 407, 480, 553, 627, 701, 773, 848, 922, 996, 1068];
const CHOICE_YS = [296, 444, 590, 739, 885];
const COLORS = ['#7BB661', '#3B6FB5', '#F0C53D', '#C8323C', '#E88A3C'];
let svgInstanceSerial = 0;

function escapeMarkup(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[character]));
}

function normalizedChoices(card) {
  const choices = card?.choices || card?.options || [];
  return choices.slice(0, 5).map((choice) => String(choice ?? ''));
}

function cardTitle(card) {
  return String(card?.title || card?.text || '');
}

// 日本語の文を2行に分ける場所（2026-12-28）。文字数の半分で切ると「休み時／間」のように語の途中で折れていたので、
// 真ん中に近い語の区切りで折る。助詞・語尾・小さい字・句読点・数え方（3|つ）を行の頭に、開く括弧を行の最後に置かない。
// 片方が長くなりすぎるとカードからはみ出すので、どちらの行も LINE_LIMIT 字（全角）までに収まる場所を先に選ぶ。
const LINE_LIMIT = 15;
const lineLength = (text) => Array.from(text).reduce((sum, char) => sum + (/[\u0020-\u007e\uff61-\uff9f]/.test(char) ? 0.55 : 1), 0);
const FUNCTION_WORD = /^(?:[はがをにのとでもやへかねよなさてただばれるらりずくけ]|とい|から|まで|より|だけ|など|しか|でも|には|では|とは|って|たら|たり|たい|ない|なら|ます|です|した|して|する|てる|いる|ある|なる|こと|もの|とき|ため|よう|そう)$/;
function japaneseBreak(text) {
  const middle = Math.ceil(text.length / 2);
  if (typeof Intl.Segmenter !== 'function') return middle;
  let best = { cut: middle, cost: Infinity };
  let previous = '';
  for (const { segment, index } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
    if (index > 0) {
      const [first, second] = [lineLength(text.slice(0, index)), lineLength(text.slice(index))];
      let cost = Math.abs(first - second) + Math.max(0, first - LINE_LIMIT, second - LINE_LIMIT) * 50;
      if (/^[\p{Pe}\p{Pf}\p{Po}\sー〜～々ぁぃぅぇぉっゃゅょァィゥェォッャュョ%％]/u.test(segment) || /[\p{Ps}\p{Pi}]$/u.test(previous)) cost += 200;
      else if (FUNCTION_WORD.test(segment) && !/^よ[かくいり]/.test(text.slice(index)) || /^[おご]$|[0-9０-９]$/.test(previous)) cost += 100;
      else if (/^[ぁ-ん]+$/.test(segment)) cost += /^こと/.test(segment) ? 14 : 6;
      else if (/^(?:[日後方人]|[時事]に?)$/.test(segment) && /[うくぐすつぶむるいた]$/.test(previous)) cost += 8; // 「選ぶ／時に」
      // 「待ち／受け」「推し／活」「テーマ／カラー」のような、ひと続きの言葉の間
      else if (/[一-龠][きぎしちびみりいえけげせてねべめれ]$/.test(previous) && /^[一-龠]/.test(segment) || /[ァ-ヶー]$/.test(previous) && /^[ァ-ヶ]/.test(segment)) cost += 10;
      else if (/[ァ-ヶー一-龠々]$/.test(previous)) cost += 4;
      if (/^(?:[はがをでて]|から|たら|なら)$|に$/.test(previous)) cost -= 3;
      if (cost < best.cost) best = { cut: index, cost };
    }
    previous = segment;
  }
  return best.cut;
}

function splitLine(value, limit, locale = 'ja') {
  const text = String(value || '').trim();
  if (text.length <= limit) return [text];
  // 2026-11-25（Gemini 見直し3）：英語も単語の区切りで折り返す（文字数の半分で切ると単語の途中で分かれていた）
  if (locale !== 'ja') return wrapLocalizedText(text, locale, 2);
  const cut = japaneseBreak(text);
  return [text.slice(0, cut), text.slice(cut)];
}

function textElement(lines, { x, y, size, lineGap = 44, className = '', locale = 'ja', fitWidth = 0 }) {
  const startY = y - ((lines.length - 1) * lineGap) / 2;
  const rtl = ['ar', 'he'].includes(locale) ? ' direction="rtl" unicode-bidi="plaintext"' : '';
  return `<text class="${className}" x="${x}" y="${startY}" font-size="${size}" text-anchor="middle" dominant-baseline="middle"${rtl}>
    ${lines.map((line, index) => {
      const estimatedWidth = Array.from(line).reduce((sum, char) => sum + (/\p{Script=Latin}/u.test(char) ? 0.65 : /\s/.test(char) ? 0.35 : 1), 0) * size;
      const fit = fitWidth && estimatedWidth > fitWidth ? ` textLength="${fitWidth}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<tspan x="${x}" dy="${index === 0 ? 0 : lineGap}"${fit}>${escapeMarkup(line)}</tspan>`;
    }).join('')}
  </text>`;
}

function dynamicQuestionCardSvg(card, locale = 'ja', definitionPrefix) {
  const title = cardTitle(card);
  const choices = normalizedChoices(card);
  const titleLines = splitLine(title, 13, locale);
  const titleSize = titleLines.length > 1 ? 38 : title.length >= 15 ? 40 : title.length >= 11 ? 44 : 50;
  const holes = Array.from({ length: 12 }, (_, index) => 30 + index * 63);
  const holesPath = holes
    .map((x) => `M ${x - 30} -1 a 30 30 0 1 0 60 0 a 30 30 0 1 0 -60 0`)
    .join(' ');
  const ruledLinesPath = LINE_YS.map((y) => `M 0 ${y} H ${CARD_WIDTH}`).join(' ');
  definitionPrefix ||= `notebook-card-${(++svgInstanceSerial).toString(36)}`;
  const dotShadowId = `${definitionPrefix}-dot-shadow`;
  const curlId = `${definitionPrefix}-curl`;

  return `<svg
    class="notebook-question-card-visual"
    viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}"
    width="${CARD_WIDTH}"
    height="${CARD_HEIGHT}"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <filter id="${dotShadowId}" x="-35%" y="-35%" width="170%" height="170%">
        <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#000000" flood-opacity=".24"/>
      </filter>
      <linearGradient id="${curlId}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#D8D8D8"/>
        <stop offset=".48" stop-color="#FFFFFF"/>
        <stop offset="1" stop-color="#C8C8C8"/>
      </linearGradient>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="#FFFFFF"/>
    <path d="${holesPath}" fill="#EF6E9B"/>
    <line x1="137" y1="0" x2="137" y2="${CARD_HEIGHT}" stroke="#EFABB0" stroke-width="2"/>
    <path d="${ruledLinesPath}" fill="none" stroke="#9DD0E5" stroke-width="4"/>
    <path d="M68 55 L690 55 L681 198 L66 198 Z" fill="#75C7E6" opacity=".9"/>
    <g class="notebook-question-card-copy" fill="#111111">
      ${textElement(titleLines, { x: 378, y: 132, size: titleSize, lineGap: 45, className: 'notebook-question-card-title', locale, fitWidth: locale !== 'ja' ? 610 : 0 })}
      ${choices.map((choice, index) => {
        const lines = splitLine(choice, 12, locale);
        const size = lines.length > 1 ? 34 : choice.length >= 14 ? 32 : choice.length >= 10 ? 36 : 42;
        return `<circle cx="76" cy="${CHOICE_YS[index]}" r="42" fill="${COLORS[index]}" filter="url(#${dotShadowId})"/>
          ${textElement(lines, {
            x: 406,
            y: CHOICE_YS[index],
            size,
            lineGap: 38,
            className: 'notebook-question-card-choice',
            locale,
            fitWidth: locale !== 'ja' ? 530 : 0,
          })}`;
      }).join('')}
    </g>
    <path d="M690 920 C726 932 750 1005 738 1122 L650 1122 C667 1055 677 982 690 920 Z" fill="url(#${curlId})" opacity=".94"/>
    <path d="M681 932 C716 953 731 1015 725 1122" stroke="rgba(0,0,0,.12)" stroke-width="4" fill="none"/>
  </svg>`;
}

// Screen readers get each choice once (2026-11-15): the drawn card is hidden
// from them. On answer screens the labelled choice buttons carry the choices
// (the page heading carries the title); sample cards without buttons carry a
// visually hidden title and choice list instead.
export function renderNotebookQuestionCard(card, { answerAction = '', disabled = false, locale = 'ja', definitionPrefix } = {}) {
  const accessibleChoices = normalizedChoices(card)
    .map((choice) => `<li>${escapeMarkup(choice)}</li>`)
    .join('');
  const choiceButtons = answerAction ? normalizedChoices(card).map((choice, index) => `
    <button type="button" class="notebook-card-choice-button" data-action="${escapeMarkup(answerAction)}" data-choice="${index}"
      style="top:calc(${CHOICE_YS[index] - 74} / ${CARD_HEIGHT} * 100%);height:calc(148 / ${CARD_HEIGHT} * 100%)"
      aria-label="${escapeMarkup(choice)}${answerAction === 'builder-answer' ? 'を正解に選ぶ' : 'を選ぶ'}"
      ${disabled ? 'disabled aria-busy="true"' : ''}></button>`).join('') : '';
  const accessibleText = answerAction ? ''
    : `<p class="notebook-card-accessible-choices">${escapeMarkup(cardTitle(card))}</p><ol class="notebook-card-accessible-choices">${accessibleChoices}</ol>`;
  return `${dynamicQuestionCardSvg(card, locale, definitionPrefix)}${accessibleText}${choiceButtons}`;
}
