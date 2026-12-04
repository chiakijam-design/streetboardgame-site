// 英語の昔の表示の言いかえ（日本語の文 → 英語の文）。表は src/i18n/legacy-ui-text.js、数や名前が入る文の決まりは src/i18n/legacy-patterns.js。
// 2026-12-04（作り直し W4）：表と決まりを分けた。ここには引き方（translateLegacyEnglish）だけを置く。
import { UI_TEXT } from './legacy-ui-text.js';
import { translatePattern } from './legacy-patterns.js';

export function translateLegacyEnglish(value) {
  const raw = String(value ?? '');
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  let translated = UI_TEXT.get(trimmed);
  if (!translated) translated = translatePattern(trimmed);
  if (!translated || translated === trimmed) return raw;
  const start = raw.indexOf(trimmed);
  return `${raw.slice(0, start)}${translated}${raw.slice(start + trimmed.length)}`;
}
