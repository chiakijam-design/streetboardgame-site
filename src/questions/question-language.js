// 2026-12-05（F1 Codex 10）：投稿したお題の言語の決まり（画面・サーバー・運営の画面で共通）。
// 前は日本語以外の画面が英語の既定のお題を共用するための判定（isEnglish）を、利用者が書いた文の言語にも使っていたので、
// スペイン語の画面で書いた問題も「英語」として審査・配信され、英語の利用者にスペイン語の本文が出た。
// - 投稿元（source_mode）：日本語は challenge、英語は challenge-en、ほかの言語は challenge-<言語>（例 challenge-es）
// - 採用したお題の番号：日本語は CUS…、英語は CUSEN…、ほかの言語は CUSX_<言語>_…（例 CUSX_es_…）
// - 配る相手：日本語の画面は日本語、英語の画面は英語、ほかの言語の画面は英語（国際版の共通のお題）とその言語
import { TARGET_LOCALES } from '../i18n/locales.js';

const OTHER_LOCALES = new Set(TARGET_LOCALES.filter((locale) => locale !== 'ja' && locale !== 'en'));

export function submissionSourceMode(locale) {
  if (locale === 'ja') return 'challenge';
  if (locale === 'en') return 'challenge-en';
  return OTHER_LOCALES.has(locale) ? `challenge-${locale}` : 'challenge-en';
}

export function isSubmissionSourceMode(value) {
  if (['challenge', 'live-challenge', 'challenge-en', 'live-challenge-en'].includes(value)) return true;
  const match = /^challenge-(.+)$/.exec(String(value || ''));
  return Boolean(match && OTHER_LOCALES.has(match[1]));
}

export function sourceModeLanguage(value) {
  const mode = String(value || '');
  if (mode.endsWith('-en')) return 'en';
  const match = /^challenge-(.+)$/.exec(mode);
  return match && OTHER_LOCALES.has(match[1]) ? match[1] : 'ja';
}

export function catalogIdPrefix(language) {
  if (language === 'en') return 'CUSEN';
  return OTHER_LOCALES.has(language) ? `CUSX_${language}_` : 'CUS';
}

export function catalogIdLanguage(id) {
  const value = String(id || '');
  if (value.startsWith('CUSEN')) return 'en';
  const match = /^CUSX_([A-Za-z-]+)_/.exec(value);
  return match && OTHER_LOCALES.has(match[1]) ? match[1] : 'ja';
}

// 言語の日本語の名前（運営の画面と控えの CSV）
export function languageNameJa(language) {
  if (!language || language === 'ja') return '日本語';
  try { return new Intl.DisplayNames(['ja'], { type: 'language' }).of(language) || language; } catch { return language; }
}

export function catalogLanguagesFor(locale) {
  if (locale === 'ja') return ['ja'];
  if (locale === 'en') return ['en'];
  return OTHER_LOCALES.has(locale) ? ['en', locale] : ['en'];
}
