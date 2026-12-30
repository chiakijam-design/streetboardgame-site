import { localizeLinkedDom } from './linked-paragraphs.js';
import { localizeFooterGuideDom } from './footer-guide-link.js';
import { spaceTextNextToLinks } from './inline-spacing.js';
import { localeFromPath, LOCALE_DETAILS, switchLocalePath } from './locales.js';
import { translateBoardPolicyCopy } from './challenge-board-copy.js';
import { createCatalogTranslator, requireCompleteCatalog } from './catalog-core.js';
import { translateLegacyEnglish } from './legacy-copy.js';
import { rootPublicResource, rootPublicSourceSet } from './resource-paths.js';

export const SITE_LANGUAGE_KEY = 'watachan:language:v1';
export const currentLocale = localeFromPath(window.location.pathname);
export const languagePrefix = LOCALE_DETAILS[currentLocale].prefix;
export const isEnglish = currentLocale !== 'ja'; // Existing English question IDs are the international source library.
let translator = null;
// Bundled game and shell modules share only this in-memory protection set.
// Private copy is never added to the serialized public translation catalog.
const protectedCopyKey = Symbol.for('watachan.protected-copy');
const sharedProtectedText = window[protectedCopyKey] ||= new Set();
if (currentLocale !== 'ja' && window.__WATACHAN_I18N__) {
  const data = window.__WATACHAN_I18N__;
  requireCompleteCatalog(data.entries, data.catalog, currentLocale);
  translator = createCatalogTranslator(data.entries, data.catalog.messages, { aliases: data.aliases, sharedProtectedText });
}

const ATTRIBUTE_NAMES = ['aria-label', 'placeholder', 'title', 'alt'];

export function localizedPath(path = window.location.pathname) {
  try { return switchLocalePath(path, currentLocale); }
  catch { return path; }
}

export function protectUserCopy(values) {
  translator?.protect(values);
}

// 2026-12-22（見直し ③1）：この文の訳があるか（字のない「100」「♡」などは、訳がなくてもそのままでよい）
export function hasTranslation(value) {
  const raw = String(value ?? '');
  return !isEnglish || !/\p{L}/u.test(raw) || Boolean(translator?.has(raw)) || translateText(raw) !== raw;
}

export function localizedAlert(message) { window.alert(translateText(message)); }
export function localizedConfirm(message) { return window.confirm(translateText(message)); }

export function translateText(value) {
  const raw = String(value ?? '');
  if (!isEnglish) return raw;
  const boardPolicy = translateBoardPolicyCopy(raw, currentLocale);
  if (boardPolicy !== undefined) return boardPolicy;
  if (!translator) return translateLegacyEnglish(raw);
  if (translator.isProtected(raw)) return raw;
  // The public guide is rendered again by React. Resolve its revised fixed
  // question-count copy through the existing catalog, after private-copy protection.
  if(raw.includes('1〜10問')){
    const previous=raw.split('1〜10問').join('10問');
    const translated=translateText(previous);
    if(translated!==previous)return translated.replace(/10/g,'1–10');
  }
  if (currentLocale === 'en') {
    const legacy = translateLegacyEnglish(raw);
    if (legacy !== raw) return translator.translate(legacy);
  }
  const direct = translator.translate(raw);
  if (direct !== raw) return direct;
  const shorter = translateShortQuizCount(raw);
  if (shorter !== undefined) return shorter;
  return translator.translate(translateLegacyEnglish(raw));
}

// 2026-12-03 (Astra #1-8): quizzes can have 1-10 questions, but the catalogs hold the 10-question wording
// ("{0}問目、全10問", "{0}/10問 正解", the result image text). For a shorter quiz, translate the same sentence
// with 10 and put the real total back into the one "10" of the translation. If that is not unambiguous, keep the source.
function translateShortQuizCount(raw) {
  // 2026-12-22（見直し B2）：途中保存の「Q1/3から再開できます」も、問題数によらず訳す
  const m = raw.match(/全(\d+)問|\/(\d+)(?:問|から)/);
  const total = m && (m[1] || m[2]);
  if (!total || total === '10' || Number(total) > 10 || Number(total) < 1) return undefined;
  const base = raw.replace(`全${total}問`, '全10問').replace(`/${total}問`, '/10問').replace(`/${total}から`, '/10から');
  if (base === raw) return undefined;
  const translated = translateText(base);
  if (translated === base) return undefined;
  // 2026-12-22：前を見る正規表現（(?<!…)）は iOS 16.3 以前の Safari で読み込みごと止まるので使わない
  const tens = translated.match(/\d+/g)?.filter((digits) => digits === '10') || [];
  return tens.length === 1 ? translated.replace(/\d+/g, (digits) => (digits === '10' ? total : digits)) : undefined;
}


export function localizeDom(root = document) {
  if (!isEnglish || !root) return;
  document.documentElement.lang = currentLocale;
  document.documentElement.dir = LOCALE_DETAILS[currentLocale].direction;
  localizeLinkedDom(root, currentLocale);
  localizeFooterGuideDom(root, currentLocale); // 2026-12-05：フッターの読みものは記事のある言語だけ
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    if (node.parentElement?.closest('script,style,[data-user-copy],[data-native-copy]')) return;
    const translated = translateText(node.nodeValue);
    if (translated !== node.nodeValue) node.nodeValue = spaceTextNextToLinks(node, translated, currentLocale); // 2026-11-22（Gemini 見直し4）
  });
  root.querySelectorAll?.('*').forEach((element) => {
    for (const name of ['src', 'srcset']) {
      const value = element.getAttribute(name);
      if (!value) continue;
      const normalized = name === 'srcset' ? rootPublicSourceSet(value) : rootPublicResource(value);
      if (normalized !== value) element.setAttribute(name, normalized);
    }
    ATTRIBUTE_NAMES.forEach((name) => {
      if (element.hasAttribute(name)) {
        const value = element.getAttribute(name);
        const translated = translateText(value);
        if (translated !== value) element.setAttribute(name, translated);
      }
    });
  });
  root.querySelectorAll?.('a[href^="/"]').forEach((link) => {
    const href = link.getAttribute('href');
    if (!href || /^\/(?:api(?:\/|$)|assets(?:\/|$)|dist(?:\/|$))/.test(href)) return;
    const destination = localizedPath(href);
    if (destination !== href) link.setAttribute('href', destination);
  });
}

export function rememberCurrentLanguage() {
  try {
    window.localStorage.setItem(SITE_LANGUAGE_KEY, currentLocale);
  } catch (_) {
    // Storage can be blocked in private browsing; the URL still determines the language.
  }
}
