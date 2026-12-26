// 2026-11-27 (Codex review 11/26 #2-14): keep the sitemap's <lastmod> in step with real page changes.
// data/sitemap-sources.json lists, for each URL, a fingerprint of the files (or the <head> text of a file)
// that make up its main text. tests/unit/sitemap-dates.test.mjs fails when they change but the date does not.
// Run `node tools/update-sitemap-dates.mjs` after such a change: it records the new fingerprint and
// sets that URL's <lastmod> to today (Japan time).
// 2026-12-24：部品だけを変えてページの文は変わっていないときは、最後に --same-text=<住所に入る文字> を付けると、
// その住所は指紋だけを新しくして日付は変えない（例：--same-text=/challenge/library/easy-first-meeting。何回でも付けられる）。
// 2026-12-26：指紋はファイル全体ではなく、人が読む文（題・説明・本文）だけから作る。CSS の名前や、ほかのページの文が変わっただけで
// 日付が新しくならないようにするため（前は、部品の名前が変わっただけの読みもの10本が 12/24 に変わったことになっていた）。
// 読みもの（guide/*.html）の日付の元は、そのページの dateModified の1つだけ。手書きの読みものは、文が変わっていればこの道具が
// dateModified と画面の「更新日」を今日にする。組み立てで作る読みもの（みんなの答えなど）は src/content/ の日付を直す。
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { INFO_COPY } from '../src/content/info-copy.js';
import { INTL_GUIDES } from '../src/content/intl-guides.js';
import { renderChallengeCopy, renderIntlGuide, renderPackPage } from '../src/content/search-copy.js';
import { questionPacks } from '../src/challenge/packs.js';
import { jaOnlyPacks } from '../src/challenge/seasonal-packs.js';

const root = new URL('../', import.meta.url);
const ORIGIN = 'https://www.streetboardgame.com';
export const SOURCES = {
  'https://www.streetboardgame.com/challenge': [{ file: 'challenge.html', part: 'head-text' }],
  'https://www.streetboardgame.com/guide/': [{ file: 'guide/index.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/self-quiz-questions': [{ file: 'guide/self-quiz-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/first-meeting-questions': [{ file: 'guide/first-meeting-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/couple-quiz-questions': [{ file: 'guide/couple-quiz-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/team-icebreaker-quiz': [{ file: 'guide/team-icebreaker-quiz.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/kind-questions-and-answer-check': [{ file: 'guide/kind-questions-and-answer-check.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/friend-quiz-how-to': [{ file: 'guide/friend-quiz-how-to.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/how-well-do-you-know-me-quiz': [{ file: 'guide/how-well-do-you-know-me-quiz.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/quiz-score-meaning': [{ file: 'guide/quiz-score-meaning.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/choices-writing': [{ file: 'guide/choices-writing.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/question-order': [{ file: 'guide/question-order.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/family-quiz-questions': [{ file: 'guide/family-quiz-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/streaming-video-quiz': [{ file: 'guide/streaming-video-quiz.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/online-long-distance': [{ file: 'guide/online-long-distance.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/birthday-farewell-party': [{ file: 'guide/birthday-farewell-party.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/conversation-starter-questions': [{ file: 'guide/conversation-starter-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/no-answers-troubleshooting': [{ file: 'guide/no-answers-troubleshooting.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/daily-quiz': [{ file: 'guide/daily-quiz.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers': [{ file: 'guide/answers.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-food': [{ file: 'guide/answers-food.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-daily-life': [{ file: 'guide/answers-daily-life.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-school': [{ file: 'guide/answers-school.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-friends': [{ file: 'guide/answers-friends.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-love': [{ file: 'guide/answers-love.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-personality': [{ file: 'guide/answers-personality.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-what-if': [{ file: 'guide/answers-what-if.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/answers-hobby-travel': [{ file: 'guide/answers-hobby-travel.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/data-how-many-friends-answer': [{ file: 'guide/data-how-many-friends-answer.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/data-hard-to-guess-questions': [{ file: 'guide/data-hard-to-guess-questions.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/data-average-score': [{ file: 'guide/data-average-score.html', part: 'page-text' }],
  'https://www.streetboardgame.com/guide/editorial-policy': [{ file: 'guide/editorial-policy.html', part: 'page-text' }],
  // 2026-12-03 (Astra prev #2-14): the question library page (its catalogue text and links are built from these files)
  'https://www.streetboardgame.com/challenge/library': [{ file: 'src/challenge/library-catalog.js' }, { file: 'src/generated/library-catalog.js' }],
  // 2026-12-05（F1 Gemini 11）：英・西・葡の読みもの、4言語の10問パックのページ、英・西・葡のクイズ作成ページの本文も追う
  ...Object.fromEntries(Object.entries(INTL_GUIDES).flatMap(([locale, guide]) => [
    [`${ORIGIN}/${locale}/guide/`, [{ name: 'intl-guide', render: () => renderIntlGuide(locale, null) }]],
    ...Object.entries(guide.articles).map(([key, article]) => [`${ORIGIN}/${locale}/guide/${article.slug}`, [{ name: 'intl-guide', render: () => renderIntlGuide(locale, key) }]]),
    [`${ORIGIN}/${locale}/challenge`, [{ name: 'challenge-copy', render: () => renderChallengeCopy(locale) }]],
  ])),
  // 2026-12-18：About・製品版・運営者情報に足した書き下ろしの説明（4言語）も追う
  // 英西葡の運営者情報はサイトマップに載せない（2026-12-18 本人 OK）ので、日本語の legal だけ追う
  ...Object.fromEntries(['ja', 'en', 'es', 'pt'].flatMap((locale) => ['about', 'product', 'legal']
    .filter((page) => locale === 'ja' || page !== 'legal').map((page) => [
      `${ORIGIN}${locale === 'ja' ? '' : '/' + locale}/${page}`, [{ name: 'info-copy', render: () => JSON.stringify(INFO_COPY[locale][page]) }],
    ]))),
  // 10問パックのページ（季節・テーマのパックは日本語だけ）
  ...Object.fromEntries(jaOnlyPacks().map((pack) => [`${ORIGIN}/challenge/library/${pack.slug}`, [{ name: 'pack', render: () => renderPackPage(pack.slug, 'ja') }]])),
  ...Object.fromEntries(['ja', 'en', 'es', 'pt'].flatMap((locale) => questionPacks(false).map((pack) => [
    `${ORIGIN}${locale === 'ja' ? '' : '/' + locale}/challenge/library/${pack.slug}`, [{ name: 'pack', render: () => renderPackPage(pack.slug, locale) }],
  ]))),
};

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function headText(html) {
  // Title, description and canonical only: built script names change with every JS build.
  return [/<title>[^<]*<\/title>/, /<meta name="description"[^>]*>/, /<link rel="canonical"[^>]*>/]
    .map((re) => (html.match(re) || [''])[0]).join('\n');
}

// 人が読む文だけ：題・説明・<main> の中（なければ全部）。印・部品の名前・公開日と更新日・文字をつなぐ印は入れない。
export function pageText(html) {
  const head = [/<title>[^<]*<\/title>/, /<meta name="description"[^>]*>/].map((re) => (html.match(re) || [''])[0].replace(/^<title>|<\/title>$/g, '')).join('\n');
  const at = html.indexOf('<main');
  const main = (at < 0 ? html : html.slice(at, html.indexOf('</main>', at))).split(/<(?:script|style)\b[^]*?<\/(?:script|style)\b[^>]*>/i).join('');
  return head + '\n' + main.replace(/(公開日|更新日)：\d+年\d+月\d+日｜?/g, '').split(/<[^<>]*>/).join('\n').replace(/\u2060/g, '').replace(/\s+/g, ' ').trim();
}

const guideFile = (url) => SOURCES[url].find(({ file }) => file?.startsWith('guide/'))?.file;
export const modifiedDate = (html) => html.match(/"dateModified":"(\d{4}-\d{2}-\d{2})"/)?.[1] || null;
const isBuilt = (file) => /^guide\/(?:answers|data-|editorial-policy|daily-quiz)/.test(file); // tools/build-answer-pages.mjs が作るページ

function setModified(html, date) {
  const [y, m, d] = date.split('-').map(Number), shown = `更新日：${y}年${m}月${d}日`;
  const dated = html.replace(/"dateModified":"[^"]+"/, `"dateModified":"${date}"`);
  return /更新日：\d+年/.test(dated) ? dated.replace(/更新日：\d+年\d+月\d+日/, shown) : dated.replace(/(公開日：\d+年\d+月\d+日)/, `$1｜${shown}`);
}

export async function fingerprint(url) {
  const hash = createHash('sha256');
  for (const { file, part, name, render } of SOURCES[url]) {
    if (render) { hash.update(name + '\n' + pageText(render()) + '\n'); continue; }
    const text = (await readFile(new URL(file, root), 'utf8')).replace(/\r\n/g, '\n');
    hash.update(file + '\n' + (part === 'head-text' ? headText(text) : part === 'page-text' ? pageText(text) : text) + '\n');
  }
  return hash.digest('hex').slice(0, 16);
}

export function sitemapDate(sitemap, url) {
  const m = sitemap.match(new RegExp('<loc>' + escapeRe(url) + '</loc>\\s*<lastmod>([^<]+)</lastmod>'));
  return m ? m[1] : null;
}

async function main() {
  const sameText = process.argv.slice(2).filter((arg) => arg.startsWith('--same-text=')).map((arg) => arg.slice(12)).filter(Boolean);
  const recordPath = new URL('data/sitemap-sources.json', root);
  let record = {};
  try { record = JSON.parse(await readFile(recordPath, 'utf8')); } catch {}
  const sitemapPath = new URL('sitemap.xml', root);
  let sitemap = await readFile(sitemapPath, 'utf8');
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  for (const url of Object.keys(SOURCES)) {
    const now = await fingerprint(url);
    const date = sitemapDate(sitemap, url);
    if (!date) throw new Error('not in sitemap: ' + url);
    const changed = Boolean(record[url]) && record[url].fingerprint !== now && !sameText.some((part) => url.includes(part));
    let lastmod = changed ? today : date;
    const file = guideFile(url);
    if (file) {
      const html = await readFile(new URL(file, root), 'utf8');
      if (modifiedDate(html)) {
        if (changed && !isBuilt(file) && modifiedDate(html) !== today) await writeFile(new URL(file, root), setModified(html, today));
        lastmod = changed && !isBuilt(file) ? today : modifiedDate(html);
      }
    }
    if (record[url]?.fingerprint === now && record[url]?.lastmod === lastmod && date === lastmod) continue;
    sitemap = sitemap.replace(new RegExp('(<loc>' + escapeRe(url) + '</loc>\\s*<lastmod>)[^<]+'), '$1' + lastmod);
    record[url] = { fingerprint: now, lastmod };
    console.log((changed ? 'updated ' : 'recorded ') + url + ' ' + lastmod);
  }
  await writeFile(sitemapPath, sitemap);
  await writeFile(recordPath, JSON.stringify(record, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
