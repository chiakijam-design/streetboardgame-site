export function isCustomQuestionCopy(card) {
  const customId = /^(?:CUS|USR|custom-)/;
  return Boolean(card && (card.sourceKind === 'custom' || card.custom === true
    || card.personalQuestion === true || customId.test(card.id) || customId.test(card.sourceId)));
}

export function localizedQuestionCard(card, translate) {
  if (!card || isCustomQuestionCopy(card)) return card;
  const copy = { ...card };
  for (const key of ['title', 'text', 'category']) if (typeof card[key] === 'string') copy[key] = translate(card[key]);
  for (const key of ['choices', 'options']) if (Array.isArray(card[key])) copy[key] = card[key].map(translate);
  return copy;
}

// Editing a translated display must not silently rewrite the saved snapshot.
export function editedQuestionValue(value, original, translate) {
  if (value === undefined) return original;
  const edited = String(value).trim();
  return edited === String(translate(original)).trim() ? original : edited;
}

// 2026-12-28：句読点・閉じる括弧を行の頭に、開く括弧を行の最後に置かない（「…、」の「、」だけが次の行の頭に出ていた）。
// 前に空白があって後ろに文字が続くもの（“ ¿ など）と開く括弧は後ろの語へ、ほかの記号は前の語へ付ける。
function joinPunctuation(segments) {
  const units = [];
  let opening = '';
  segments.forEach((segment, index) => {
    const next = segments[index + 1];
    const touchesNext = next !== undefined && next.trim() && !/^\p{P}/u.test(next);
    const afterSpace = !units.length || !units[units.length - 1].trim();
    if (/^\p{P}+$/u.test(segment)) {
      if (touchesNext && (afterSpace || opening || /^[\p{Ps}\p{Pi}]/u.test(segment))) { opening += segment; return; }
      if (units.length > 1 && afterSpace && !opening) units.splice(-2, 2, units[units.length - 2] + units[units.length - 1] + segment);
      else if (units.length && !opening) units[units.length - 1] += segment;
      else opening += segment;
      return;
    }
    units.push(opening + segment);
    opening = '';
  });
  if (opening) units.push(opening);
  return units;
}

// Preserve all copy while choosing word boundaries for scripts that have them.
// The drawing layer fits long lines to its available width; no text is omitted.
export function wrapLocalizedText(text, locale, maxLines) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (!value) return [];
  const segments = joinPunctuation(typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(value)].map((part) => part.segment)
    : value.split(/(\s+)/));
  const target = Math.ceil(Array.from(value).length / maxLines);
  const lines = [];
  let line = '';
  for (const segment of segments) {
    if (line.trim() && line.length + segment.length > target && lines.length < maxLines - 1 && segment.trim()) {
      lines.push(line.trim());
      line = '';
    }
    line += segment;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
