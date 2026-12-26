// Server-rendered reading copy for the search languages (2026-11-16).
// Each language has its own original text (src/content/copy-*.js); nothing
// here goes through the machine-translation catalog. The copy is added below
// the playable part of the page, so the first screen (name field and the
// create button) stays exactly as it was:
// - top page: cards after the existing page (below its footer links), outside
//   the first screen's container so that container and its decoration keep
//   exactly the same size and look
// - /challenge: a panel under the game, shown only on the first (name) screen
// - /challenge/library/<pack>: one page per 10-question pack
// `data-native-copy` keeps the browser-side translator away from this text.
import { INTL_ANSWER_STATS, INTL_STATS_FROM, INTL_STATS_TO } from '../generated/intl-answer-stats.js';
import { PACK_NOTES, PACK_STATS, PACK_STATS_PERIOD } from './pack-notes.js';
import { PACK_QUESTIONS } from '../generated/pack-questions.js';
import { LIBRARY_CATALOG } from '../generated/library-catalog.js';
import { questionPacks } from '../challenge/packs.js';
import { resultSocialUrl, tagShareUrl } from '../platform/resultShare.js';
import JA from './copy-ja.js';
import EN from './copy-en.js';
import ES from './copy-es.js';
import PT from './copy-pt.js';
import { INTL_GUIDES, INTL_GUIDE_LOCALES, intlGuideKeys } from './intl-guides.js';
import { INFO_COPY, INFO_COPY_PAGES } from './info-copy.js';
import { SEASONAL_COPY } from './seasonal-copy.js';
import { THEME_COPY } from './theme-copy.js';
import { SEASONAL_CARDS, jaOnlyPacks } from '../challenge/seasonal-packs.js';

const ORIGIN = 'https://www.streetboardgame.com';
export const SEARCH_COPY = Object.freeze({ ja: JA, en: EN, es: ES, pt: PT });
export const SEARCH_COPY_LOCALES = Object.freeze(Object.keys(SEARCH_COPY));
const HOME_PAGE_TITLES = Object.freeze({
  ja: '友達と遊べる無料クイズ作成｜わたし理解度診断',
  en: 'Know Me Quiz | Free Quiz Maker for Friends',
  es: 'Know Me Quiz | Crea un quiz gratis para tus amigos',
  pt: 'Know Me Quiz | Crie um quiz grátis para seus amigos',
});
// 2026-12-22（見直し G3・③20）：検索の結果に出る題と説明。検索に出す4言語だけの書き下ろしで、翻訳データは通さない。
// ほかの30言語は noindex なので、今までの文のまま。数字（1〜10問・500人・パック9つ・10問）は画面の決まりと同じ。
export const SEARCH_META = Object.freeze({
  '/': Object.freeze({
    ja: [HOME_PAGE_TITLES.ja, '友達クイズを無料で作れます。自分のことを1〜10問出題し、URLを送るだけで最大500人が答えを予想。登録・アプリ不要、結果は画像でシェアできます。'],
    en: [HOME_PAGE_TITLES.en, 'Make a free friend quiz about yourself. Pick 1–10 questions and share the link, and up to 500 friends guess your answers. No sign-up, no app.'],
    es: [HOME_PAGE_TITLES.es, 'Crea gratis un quiz de amigos sobre ti. Elige de 1 a 10 preguntas, comparte el enlace y hasta 500 amigos adivinan tus respuestas. Sin registro ni app.'],
    pt: [HOME_PAGE_TITLES.pt, 'Crie grátis um quiz de amigos sobre você. Escolha de 1 a 10 perguntas, compartilhe o link e até 500 amigos adivinham suas respostas. Sem cadastro nem app.'],
  }),
  '/challenge/library': Object.freeze({
    ja: ['友達クイズの問題・お題一覧｜無料の10問パック｜わたし理解度診断', '友達クイズにそのまま使える問題とお題の一覧。初対面・学校・食べもの・休日・価値観・思い出など、9つの10問パックから選べます。無料・登録不要で、問題も選択肢も書きかえられます。'],
    en: ['Friend Quiz Questions: 9 Free 10-Question Packs | Know Me Quiz', 'Ready-to-use questions for a friend quiz about yourself: school, food, days off, values, memories and more. Free, no sign-up, every question editable.'],
    es: ['Preguntas para un quiz de amigos: 9 paquetes de 10 | ¿Cuánto me conoces?', 'Preguntas listas para un quiz de amigos sobre ti: escuela, comida, días libres, valores, recuerdos y más. Gratis, sin registro, y todas se pueden editar.'],
    pt: ['Perguntas para quiz de amigos: 9 pacotes de 10 | Quanto você me conhece?', 'Perguntas prontas para um quiz de amigos sobre você: escola, comida, dias de folga, valores, memórias e mais. Grátis, sem cadastro, e dá para editar todas.'],
  }),
  '/about': Object.freeze({
    ja: ['わたし理解度診断とは？友達に答えを当ててもらう無料クイズの紹介', '「わたし理解度診断」は、自分のことを友達に当ててもらう無料の友達クイズです。大切にしていること、理解度ボードのしくみ、運営者、感想・お問い合わせの送り方を紹介します。'],
    en: ['What Is the Know Me Quiz? A Free Quiz Your Friends Answer About You', 'The Know Me Quiz is a free friend quiz: your friends guess your answers. See the idea behind it, how the leaderboard works, who runs it, and how to contact us.'],
    es: ['¿Qué es este quiz? El quiz gratis en el que tus amigos adivinan tus respuestas', 'La idea de ¿Cuánto me conoces?, lo que valoramos, cómo funciona la tabla de clasificación, quién lo gestiona y cómo enviar comentarios o consultas.'],
    pt: ['O que é este quiz? O quiz grátis em que seus amigos adivinham suas respostas', 'A ideia do Quanto você me conhece?, o que valorizamos, como funciona o ranking, quem administra o site e como enviar comentários ou dúvidas.'],
  }),
});

// 題・説明と、同じ文を使っている OGP・X・構造化データをまとめて置きかえる（</head> より前だけ）。
export function applySearchMeta(html, locale, page) {
  const meta = SEARCH_META[page]?.[locale];
  const end = html ? html.search(/<\/head>/i) : -1;
  if (!meta || end < 0) return html;
  const [title, description] = meta.map(escapeHtml);
  const tag = (head, name, value) => head.replace(new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*(")`, 'i'), (whole, open, close) => open + value + close);
  let head = html.slice(0, end);
  const before = /<meta name="description" content="([^"]*)"/i.exec(head)?.[1];
  head = head.replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);
  // トップの OGP の題は、シェアで見慣れた合言葉のまま
  if (page !== '/') for (const name of ['og:title', 'twitter:title']) head = tag(head, name, title);
  for (const name of ['description', 'og:description', 'twitter:description']) head = tag(head, name, description);
  if (before) head = head.split(`"description":${JSON.stringify(before)}`).join(`"description":${JSON.stringify(meta[1])}`)
    .split(`"description": ${JSON.stringify(before)}`).join(`"description": ${JSON.stringify(meta[1])}`);
  return head + html.slice(end);
}
export const PACK_SLUGS = Object.freeze(questionPacks(false).map((pack) => pack.slug));
// Related packs, chosen by theme (same in every language).
export const RELATED_PACKS = Object.freeze({
  'easy-first-meeting': ['food-preferences', 'holiday-outings', 'school-after-school'],
  'school-after-school': ['memories-past', 'easy-first-meeting', 'smartphone-social-fandom'],
  'food-preferences': ['easy-first-meeting', 'holiday-outings', 'my-manual'],
  'my-manual': ['unexpected-side', 'values-future', 'food-preferences'],
  'unexpected-side': ['my-manual', 'values-future', 'memories-past'],
  'holiday-outings': ['food-preferences', 'smartphone-social-fandom', 'easy-first-meeting'],
  'smartphone-social-fandom': ['holiday-outings', 'unexpected-side', 'school-after-school'],
  'values-future': ['my-manual', 'memories-past', 'unexpected-side'],
  'memories-past': ['school-after-school', 'values-future', 'unexpected-side'],
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
// Copy strings may contain [label](/path) links to the site's own pages.
function inline(value) {
  return escapeHtml(value).replace(/\[([^\]]+)\]\((\/[^)\s]*|#[a-z-]+)\)/g, (whole, label, href) => `<a href="${href}">${label}</a>`);
}
const prefix = (locale) => (locale === 'ja' ? '' : '/' + locale);
export const packPagePath = (slug, locale) => `${prefix(locale)}/challenge/library/${slug}`;
export const packPageUrl = (slug, locale) => ORIGIN + packPagePath(slug, locale);

// 季節のパックのお題（同梱の本文。本番では src/worker/content-pages.js が公開中のお題の本文で並べる）
const JA_ONLY_COPY = Object.freeze({ ...SEASONAL_COPY, ...THEME_COPY });
// 似た題材のパックから、テーマ別の「○○編」へのリンク（日本語だけ）
const THEME_FOR_PACK = Object.freeze({ 'smartphone-social-fandom': ['oshi-fan-life'], 'values-future': ['love-story'], 'school-after-school': ['school-days'] });
export function seasonalQuestions(slug) {
  const byId = new Map([...LIBRARY_CATALOG.flatMap(({ questions }) => questions), ...SEASONAL_CARDS].map((card) => [String(card.id), card]));
  return (jaOnlyPacks().find((pack) => pack.slug === slug)?.questionIds || []).map((id) => byId.get(id)).filter(Boolean);
}

export function matchPackPage(path) {
  const match = /^(?:\/([a-z]{2}(?:-[A-Za-z]{2,4})?))?\/challenge\/library\/([a-z0-9-]+)$/.exec(path);
  // 季節のパック（2026-12-24）は日本語だけ。ほかの言語の住所は、ない住所として扱う
  if (match && JA_ONLY_COPY[match[2]] && [undefined, 'ja'].includes(match[1])) return { locale: 'ja', slug: match[2] };
  if (!match || !PACK_SLUGS.includes(match[2])) return null;
  return { locale: match[1] || 'ja', slug: match[2] };
}

function packTitle(slug, locale) {
  return (SEARCH_COPY[locale].packs[slug] || JA_ONLY_COPY[slug]).title;
}

// 2026-12-03 (Astra #2-1): an example question links to the quiz maker of the same language with that question first
// (/<locale>/challenge?question=ID; the maker already puts a public question given in the URL first).
// 2026-12-22：日本語の選択肢は、1つの選択肢の途中で改行しない（前は最後の行が1文字だけになることがあった）。
function choiceList(choices, copy, locale) {
  const separator = copy.ui.choiceSeparator;
  if (locale !== 'ja') return choices.map(escapeHtml).join(separator);
  const parts = choices.map((choice, index) => choice + (index < choices.length - 1 ? separator : ''));
  // 最後の選択肢が1〜2文字のときは、1つ前と一緒に折る
  if (parts.length > 1 && [...parts.at(-1)].length <= 3 && [...parts.at(-2)].length <= 12) parts.push(parts.splice(-2).join(''));
  return parts.map((part) => `<span style="display:inline-block">${escapeHtml(part)}</span>`).join('');
}

function questionList(questions, copy, locale = '') {
  const maker = (id) => `${locale && locale !== 'ja' ? '/' + locale : ''}/challenge?question=${encodeURIComponent(id)}`;
  return `<ol class="wata-guide__questions">${questions.map((question) => `<li${question.id ? ` data-qid="${escapeHtml(question.id)}"` : ''}><b>${question.id ? `<a href="${escapeHtml(maker(question.id))}">${escapeHtml(question.title)}</a>` : escapeHtml(question.title)}</b><span>${escapeHtml(copy.ui.choices)}${choiceList(question.choices, copy, locale)}</span></li>`).join('')}</ol>`;
}

// 2026-12-22（見直し G4）：10問パックのページだけ、お題ごとのひとことと、実際の答えの割れ方を足す。
function packQuestionList(questions, copy, locale, notes = PACK_NOTES[locale] || {}) {
  const parts = questionList(questions, copy, locale).split('</li>');
  return parts.map((part, index) => {
    const question = questions[index];
    if (!question) return part;
    const note = notes[question.id];
    const stats = locale === 'ja' ? PACK_STATS[question.id] : null;
    const top = (stats?.[0] || []).filter(([choice]) => question.choices.includes(choice));
    return part
      + (stats ? `<span class="wata-guide__stats">${top.length ? `出題者の答え：${top.map(([choice, share], order) => `<span style="display:inline-block">${escapeHtml(choice)} ${share}%${order < top.length - 1 ? '・' : ''}</span>`).join('')}　` : ''}<span style="white-space:nowrap">当てた人：${stats[1]}%</span></span>` : '')
      + (note ? `<span class="wata-guide__note">${keepJaTail(escapeHtml(note), locale)}</span>` : '') + '</li>';
  }).join('');
}

function packLinks(locale, slugs = PACK_SLUGS) {
  const copy = SEARCH_COPY[locale];
  return `<ul class="wata-guide__packs">${slugs.map((slug) => `<li><a href="${packPagePath(slug, locale)}">${escapeHtml(packTitle(slug, locale))}</a><span>${keepJaTail(escapeHtml((copy.packs[slug] || JA_ONLY_COPY[slug]).summary), locale)}</span></li>`).join('')}</ul>`;
}

// 2026-12-18：日本語の文は、スマホで最後の行が1〜2文字にならないよう、最後の4文字を折らない。
// 文の終わりがリンクと句点だけのとき（…[読みもの](/guide/)。）は、短いリンクごと折らないようにする。
const NOWRAP = (html) => `<span style="white-space:nowrap">${html}</span>`;
export function keepJaTail(html, locale) {
  if (locale !== 'ja' || !html) return html;
  const plain = /[^<>]*$/.exec(html)[0];
  if ([...plain].length >= 5 && !plain.includes('&')) {
    const chars = [...plain];
    return html.slice(0, html.length - plain.length) + chars.slice(0, -4).join('') + NOWRAP(chars.slice(-4).join(''));
  }
  const link = /<a\b[^>]*>([^<]{1,10})<\/a>[^<>&]{0,3}$/.exec(html);
  return link ? html.slice(0, link.index) + NOWRAP(link[0]) : html;
}

// 2026-12-26：英・西・葡の「40の質問」の読みものに、日本語版のクイズの集計を付ける。どこの数字かを、数字の前の文で必ず言う。
const INTL_STATS_COPY = {
  en: { top: 'Most common answer', hit: 'friends who guessed right', note: (from, to) => `The percentages under some questions are real: they come from quizzes made with the Japanese version of this site between ${from} and ${to}. We only show a question with at least 30 quizzes and 50 guesses behind it. Picking at random is right 20% of the time, so a low number means a question even friends find hard.` },
  es: { top: 'Respuesta más común', hit: 'amigos que acertaron', note: (from, to) => `Los porcentajes que aparecen bajo algunas preguntas son reales: salen de los quizzes creados en la versión japonesa de este sitio entre el ${from} y el ${to}. Solo los mostramos si hay al menos 30 quizzes y 50 intentos. Al azar se acierta el 20 %, así que un número bajo indica una pregunta difícil incluso para los amigos.` },
  pt: { top: 'Resposta mais comum', hit: 'amigos que acertaram', note: (from, to) => `As porcentagens abaixo de algumas perguntas são reais: vêm dos quizzes criados na versão japonesa deste site entre ${from} e ${to}. Só mostramos quando há pelo menos 30 quizzes e 50 palpites. No chute, a chance de acertar é de 20%, então um número baixo indica uma pergunta difícil até para os amigos.` },
};
const intlStatsDay = (value, locale) => new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
export const intlStatsNote = (locale) => INTL_STATS_COPY[locale].note(intlStatsDay(INTL_STATS_FROM, locale), intlStatsDay(INTL_STATS_TO, locale));
function withIntlStats(html, questions, locale) {
  const label = INTL_STATS_COPY[locale];
  return html.split('</li>').map((part, index) => {
    const question = questions[index], row = question && INTL_ANSWER_STATS[question.id];
    if (!question) return part;
    return part + (row ? `<span class="wata-guide__stats">${escapeHtml(label.top)}: ${escapeHtml(question.choices[row[0]])} (${row[1]}%) · ${escapeHtml(label.hit)}: ${row[2]}%</span>` : '') + '</li>';
  }).join('');
}

function section(part, locale, stats = false) {
  const copy = SEARCH_COPY[locale];
  const text = (value) => keepJaTail(inline(value), locale);
  let html = `<h2>${escapeHtml(part.h)}</h2>`;
  for (const item of part.p || []) html += `<p>${text(item)}</p>`;
  if (part.ul) html += `<ul>${part.ul.map((item) => `<li>${text(item)}</li>`).join('')}</ul>`;
  if (part.ol) html += `<ol class="wata-guide__steps">${part.ol.map((item) => `<li>${text(item)}</li>`).join('')}</ol>`;
  if (part.examples) {
    const questions = part.examples.map(([slug, index]) => PACK_QUESTIONS[slug][locale][index]);
    html += stats ? withIntlStats(questionList(questions, copy, locale), questions, locale) : questionList(questions, copy, locale);
  }
  if (part.packs) html += packLinks(locale);
  if (part.faq) html += `<dl class="wata-guide__faq">${part.faq.map(([question, answer]) => `<dt>${text(question)}</dt><dd>${text(answer)}</dd>`).join('')}</dl>`;
  for (const item of part.after || []) html += `<p>${text(item)}</p>`;
  if (part.cta) html += `<p class="wata-guide__cta"><a href="${escapeHtml(part.cta[1])}">${escapeHtml(part.cta[0])}</a></p>`;
  return html;
}

const SHARED_STYLE = '.wata-guide{text-align:start;font-family:inherit;font-weight:500;line-height:1.8;color:#1A1A1A}'
  + '.wata-guide h2{margin:0 0 10px;font-size:19px;line-height:1.45;font-weight:900;text-wrap:balance}'
  + '.wata-guide p{margin:0 0 10px;font-size:14px}.wata-guide ul,.wata-guide ol{margin:0 0 10px;padding-inline-start:1.3em;font-size:14px}.wata-guide li{margin:5px 0}'
  + '.wata-guide a{color:#B81745;font-weight:800;text-underline-offset:3px}'
  + '.wata-guide__questions li b{display:block;text-wrap:balance}.wata-guide__questions li>span{display:block;font-size:13px;color:#5b4b52}'
  + '.wata-guide__questions li>.wata-guide__stats{margin-top:2px;color:#9E1239;font-weight:800;font-variant-numeric:tabular-nums}.wata-guide__questions li>.wata-guide__note{margin:2px 0 10px;font-size:14px;color:#1A1A1A}.wata-guide .wata-guide__source{font-size:12px;color:#5b4b52}'
  + '.wata-guide__packs{list-style:none;padding:0!important}.wata-guide__packs li{padding:8px 0;border-top:1px dashed #c6b4bd}.wata-guide__packs a{display:inline-flex;align-items:center;min-height:32px}.wata-guide__packs span{display:block;font-size:13px;color:#5b4b52}.wata-guide .wata-guide__label{display:inline;font-size:14px;color:inherit}.wata-guide__packs li span span{display:inline;color:inherit}'
  + '.wata-guide__faq{margin:0}.wata-guide__faq dt{margin-top:12px;font-size:14px;font-weight:900}.wata-guide__faq dd{margin:4px 0 0;font-size:14px}'
  + '.wata-guide__cta a{display:inline-flex;align-items:center;min-height:44px}';

// 2026-11-25（AdSense「有用性の低いコンテンツ」の直し）：日本語のページから読みもの（/guide/）へつなぐ。
// 読みものは日本語だけなので、ほかの言語のページには出さない。
export const GUIDE_LINKS_JA = Object.freeze([
  // 2026-12-18（AdSense 3回目の直し）：はじめての人向けの1本を先頭に
  ['/guide/friend-quiz-how-to', '友達クイズの作り方'],
  // 2026-12-24（改善案9）：自分のサイトの数字で書いた集計
  ['/guide/daily-quiz', 'みんなの答え当てクイズ（1人で毎日3問）'],
  ['/guide/answers', 'みんなの答え（お題ごとの集計）'],
  ['/guide/self-quiz-questions', '自分クイズの問題例50'],
  ['/guide/first-meeting-questions', '初対面で盛り上がる質問の選び方'],
  ['/guide/couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ'],
  ['/guide/team-icebreaker-quiz', '職場・チームのアイスブレイクに使う自分クイズ'],
  ['/guide/kind-questions-and-answer-check', 'みんなが楽しめる質問の選び方と、答え合わせのコツ'],
  ['/guide/family-quiz-questions', '家族・親子で遊ぶ理解度クイズ'],
  ['/guide/conversation-starter-questions', '会話のきっかけになる質問60'],
  // 2026-12-22（見直し ③22）：ほかの読みものからのリンクが少なかった2本も、どのページからも行けるように
  ['/guide/how-well-do-you-know-me-quiz', '「私のことどれだけ知ってる？」クイズとは'],
  ['/guide/quiz-score-meaning', '理解度クイズは何点なら高い？'],
]);
export function guideLinksJa(heading = '<h2>読みもの</h2>') {
  return heading + '<p>問題の選び方や、場面ごとの遊び方をまとめて<span style="white-space:nowrap">います。</span></p><ul class="wata-guide__reading">'
    // 2026-12-18：スマホで最後の行が1〜2文字にならないよう、題の最後の4文字は折らない
    + GUIDE_LINKS_JA.map(([href, label]) => `<li><a href="${href}">${escapeHtml(label.slice(0, -4))}<span style="white-space:nowrap">${escapeHtml(label.slice(-4))}</span></a></li>`).join('')
    + '<li><a href="/guide/">読みもの一覧</a></li></ul>';
}

// 2026-12-22（見直し G4）：10問パックのページには、そのパックに合う4本だけを、すすめる理由つきで出す（前は全ページに同じ一覧を出していた）。
const PACK_GUIDES_JA = Object.freeze({
  'easy-first-meeting': [['first-meeting-questions', '初対面で盛り上がる質問の選び方', 'クラス替えや新しい職場で使うときに'], ['conversation-starter-questions', '会話のきっかけになる質問60', 'クイズにせず、口で聞きたいときに'], ['team-icebreaker-quiz', '職場・チームのアイスブレイクに使う自分クイズ', '朝会や新メンバーの紹介に'], ['how-well-do-you-know-me-quiz', '「私のことどれだけ知ってる？」クイズとは', '相手に遊びの説明をするときに']],
  'school-after-school': [['question-order', '3問・5問・10問の使い分けと、問題の並べ方', 'クラスのグループに何問送るか迷ったら'], ['birthday-farewell-party', '誕生日・送別会・歓迎会で使う「主役のクイズ」', 'お別れ会や卒業の集まりに'], ['no-answers-troubleshooting', '答えてもらえない・盛り上がらないときの見直し方', 'グループで流されてしまったら'], ['friend-quiz-how-to', '友達クイズの作り方', 'はじめて作る人の手順']],
  'food-preferences': [['self-quiz-questions', '自分クイズの問題例50', '食べもの以外のジャンルも混ぜたいときに'], ['choices-writing', '5つの選択肢の作り方', '自分の好物が選択肢にないときに'], ['family-quiz-questions', '家族・親子で遊ぶ理解度クイズ', '食卓の話から家族の話へ'], ['couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ', '一緒に食べる回数が多い二人に']],
  'my-manual': [['kind-questions-and-answer-check', 'みんなが楽しめる質問の選び方と、答え合わせのコツ', '気持ちの話をやさしく返すために'], ['quiz-score-meaning', '理解度クイズは何点なら高い？', '低い点が出て気になったときに'], ['couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ', 'パートナーとトリセツを交換するときに'], ['online-long-distance', '離れている友だちと遊ぶ理解度クイズ', '通話しながら答え合わせをするときに']],
  'unexpected-side': [['quiz-score-meaning', '理解度クイズは何点なら高い？', '外れやすいパックなので、点数の見方を先に'], ['choices-writing', '5つの選択肢の作り方', '自分だけの「意外な答え」を足すときに'], ['birthday-farewell-party', '誕生日・送別会・歓迎会で使う「主役のクイズ」', '主役の意外な一面をみんなで当てるときに'], ['kind-questions-and-answer-check', 'みんなが楽しめる質問の選び方と、答え合わせのコツ', '印象の話で相手を傷つけないために']],
  'holiday-outings': [['couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ', '次のデートの行き先を決める前に'], ['family-quiz-questions', '家族・親子で遊ぶ理解度クイズ', '帰省や家族旅行の計画に'], ['conversation-starter-questions', '会話のきっかけになる質問60', '移動中の車や電車で'], ['team-icebreaker-quiz', '職場・チームのアイスブレイクに使う自分クイズ', '連休明けの朝会の話題に']],
  'smartphone-social-fandom': [['online-long-distance', '離れている友だちと遊ぶ理解度クイズ', 'SNSで知り合った友だちと遊ぶときに'], ['friend-quiz-how-to', '友達クイズの作り方', 'URLの送り方とひとことの例'], ['no-answers-troubleshooting', '答えてもらえない・盛り上がらないときの見直し方', '既読のまま返ってこないときに'], ['self-quiz-questions', '自分クイズの問題例50', '推しの問題を自分で書き足すときに']],
  'values-future': [['question-order', '3問・5問・10問の使い分けと、問題の並べ方', '重めのお題をどこに置くか'], ['kind-questions-and-answer-check', 'みんなが楽しめる質問の選び方と、答え合わせのコツ', 'お金や将来の話をするときの気づかい'], ['couple-quiz-questions', 'カップル・夫婦で遊ぶ理解度クイズ', '二人のこれからを話すきっかけに'], ['quiz-score-meaning', '理解度クイズは何点なら高い？', '価値観が合わないと感じたときに']],
  'memories-past': [['family-quiz-questions', '家族・親子で遊ぶ理解度クイズ', '子どものころを知っている家族へ'], ['online-long-distance', '離れている友だちと遊ぶ理解度クイズ', '遠くに引っ越した幼なじみと'], ['birthday-farewell-party', '誕生日・送別会・歓迎会で使う「主役のクイズ」', '同窓会や誕生日の余興に'], ['conversation-starter-questions', '会話のきっかけになる質問60', '思い出話をもう少し続けたいときに']],
});
function packGuidesJa(slug, guides = PACK_GUIDES_JA[slug]) {
  return `<ul class="wata-guide__packs wata-guide__reading" data-guide-links>${guides.map(([key, label, when]) => `<li><a href="/guide/${key}"><span class="wata-guide__label">${keepJaTail(escapeHtml(label), 'ja')}</span></a><span>${keepJaTail(escapeHtml(when), 'ja')}</span></li>`).join('')}</ul><p><a href="/guide/">読みもの一覧 →</a></p>`;
}

// Top page: one card per section, styled like the name form above it, on a
// strip with the same width and color as the page above.
export function renderHomeCopy(locale) {
  const copy = SEARCH_COPY[locale];
  if (!copy) return '';
  const style = '<style>' + SHARED_STYLE
    + '.wata-guide--home{box-sizing:border-box;display:grid;gap:14px;width:100%;max-width:600px;margin:0 auto;padding:8px 24px 32px;background:#EC4F88;font-family:"Noto Sans JP",sans-serif}html[lang]:not([lang="ja"]) .wata-guide--home{font-family:system-ui,sans-serif}'
    + '.wata-guide--home .wata-guide__card{padding:16px 16px 8px;background:#FFFFFF;border:3px solid #1A1A1A;border-radius:18px;box-shadow:5px 5px 0 #D63A75}'
    + '</style>';
  return `<div class="wata-guide wata-guide--home" data-native-copy data-wata-guide="home" lang="${locale}">${style}`
    + copy.home.map((part) => `<section class="wata-guide__card">${section(part, locale)}</section>`).join('')
    + (locale === 'ja' ? `<section class="wata-guide__card" data-guide-links>${guideLinksJa()}</section>` : '')
    + (INTL_GUIDES[locale] ? `<section class="wata-guide__card" data-guide-links>${intlGuideLinks(locale)}</section>` : '')
    + '</div>';
}

// /challenge: one panel under the game. While someone is writing or answering
// questions (any mode other than the first screen) it is hidden.
export function renderChallengeCopy(locale) {
  const copy = SEARCH_COPY[locale];
  if (!copy) return '';
  const style = '<style>' + SHARED_STYLE
    + 'html[data-challenge-mode]:not([data-challenge-mode="create"]) .wata-guide--challenge{display:none}'
    + '.wata-guide--challenge h2{margin-top:22px}.wata-guide--challenge h2:first-of-type{margin-top:0}'
    + '</style>';
  return `<section class="challenge-panel wata-guide wata-guide--challenge" data-native-copy data-wata-guide="challenge" lang="${locale}">${style}`
    + copy.challenge.map((part) => section(part, locale)).join('')
    + (locale === 'ja' ? `<div data-guide-links>${guideLinksJa()}</div>` : '')
    // 2026-12-05（F1 Gemini 13）：英語・スペイン語・ポルトガル語のクイズ作成ページにも、その言語の読みものへのリンクを出す
    // （作り始めると .wata-guide--challenge ごと隠れる）
    + (locale !== 'ja' && INTL_GUIDES[locale] ? `<div data-guide-links>${intlGuideLinks(locale)}</div>` : '')
    + '</section>';
}

// /<locale>/challenge/library: crawlable links to the pack pages.
export function renderLibraryPackLinks(locale) {
  const copy = SEARCH_COPY[locale];
  if (!copy) return '';
  const examples = [...new Map(PACK_SLUGS.flatMap((slug) => PACK_QUESTIONS[slug][locale].slice(0, 4))
    .map((question) => [question.id, question])).values()];
  return `<section class="challenge-panel wata-guide" data-native-copy data-wata-guide="library" lang="${locale}"><style>${SHARED_STYLE}</style>`
    + `<h2>${escapeHtml(copy.ui.packListTitle)}</h2><p>${keepJaTail(inline(copy.ui.packListLead), locale)}</p>${packLinks(locale)}`
    + (locale === 'ja' ? '' : `<details data-library-examples><summary>${escapeHtml(copy.ui.questions)}</summary>${questionList(examples, copy, locale)}</details>`)
    + '</section>';
}

export function injectHomeCopy(html, locale) {
  if (!html || !SEARCH_COPY[locale] || html.includes('data-wata-guide="home"')) return html;
  html = applySearchMeta(html, locale, '/');
  const end = html.indexOf('<!-- /home-prerender -->');
  if (end < 0) return html;
  const mainEnd = html.lastIndexOf('</main>', end);
  const at = mainEnd > 0 ? mainEnd + '</main>'.length : end;
  return html.slice(0, at) + renderHomeCopy(locale) + html.slice(at);
}

function beforeMainEnd(html, addition) {
  const at = html.lastIndexOf('</main>');
  return at < 0 ? html : html.slice(0, at) + addition + html.slice(at);
}
export function injectChallengeCopy(html, locale) {
  if (!html || !SEARCH_COPY[locale] || html.includes('data-wata-guide="challenge"')) return html;
  return beforeMainEnd(html, renderChallengeCopy(locale));
}
// お題ライブラリの見出しは /challenge と同じ文にせず「10問パック」にする（2026-11-16）。
export function setLibraryHeading(html, locale) {
  if (!html || !SEARCH_COPY[locale]) return html;
  return html.replace(/(<div class="challenge-app-placeholder__hero"><h1>)[\s\S]*?(<\/h1>)/, `$1${escapeHtml(SEARCH_COPY[locale].ui.packListTitle)}$2`);
}
export function injectLibraryPackLinks(html, locale) {
  if (!html || !SEARCH_COPY[locale] || html.includes('data-wata-guide="library"')) return setLibraryHeading(html, locale);
  return setLibraryHeading(beforeMainEnd(html, renderLibraryPackLinks(locale)), locale);
}
// 2026-12-18（本人 OK・AdSense の直し）：About・製品版・運営者情報のページに、書き下ろしの説明を足す（文は src/content/info-copy.js）。
// About・製品版は、画面（React が描き直す #root）の外・すぐ下に、トップと同じカードの形で置く。
// 運営者情報は、ほかの欄と同じ形（legal-card）で本文の最後に置く。
// 前後の印（<!-- info-copy --> … <!-- /info-copy -->）は、言語のページを作るときに日本語の分を外すために使う（removeInfoCopy）。
const INFO_OPEN = '<!-- info-copy -->';
const INFO_CLOSE = '<!-- /info-copy -->';
export function renderInfoCopy(locale, page) {
  const key = INFO_COPY_PAGES[page];
  const parts = key && INFO_COPY[locale]?.[key];
  if (!parts) return '';
  if (key === 'legal') {
    return INFO_OPEN + parts.map((part) => `<section class="legal-card" data-native-copy data-wata-guide="legal" lang="${locale}">${section(part, locale)}</section>`).join('') + INFO_CLOSE;
  }
  const style = '<style>' + SHARED_STYLE
    + '.wata-guide--info{box-sizing:border-box;display:grid;gap:14px;width:100%;max-width:600px;margin:0 auto;padding:8px 20px 32px;background:#EC4F88;font-family:"Noto Sans JP",sans-serif}html[lang]:not([lang="ja"]) .wata-guide--info{font-family:system-ui,sans-serif}'
    + '.wata-guide--info .wata-guide__card{padding:16px 16px 8px;background:#FFFFFF;border:3px solid #1A1A1A;border-radius:14px;box-shadow:4px 4px 0 #1A1A1A}'
    + '</style>';
  return INFO_OPEN + `<div class="wata-guide wata-guide--info" data-native-copy data-wata-guide="${key}" lang="${locale}">${style}`
    + parts.map((part) => `<section class="wata-guide__card">${section(part, locale)}</section>`).join('')
    + '</div>' + INFO_CLOSE;
}
export function injectInfoCopy(html, locale, page) {
  if (!html || html.includes(INFO_OPEN)) return html;
  const addition = renderInfoCopy(locale, page);
  if (!addition) return html;
  if (INFO_COPY_PAGES[page] === 'legal') return beforeMainEnd(html, addition);
  const mark = '<!-- /home-prerender -->';
  const at = html.indexOf(mark);
  return at < 0 ? html : html.slice(0, at + mark.length) + addition + html.slice(at + mark.length);
}
export function removeInfoCopy(html) {
  if (!html) return html;
  const start = html.indexOf(INFO_OPEN);
  const end = start < 0 ? -1 : html.indexOf(INFO_CLOSE, start);
  return end < 0 ? html : html.slice(0, start) + html.slice(end + INFO_CLOSE.length);
}
// Localized pages (en/es/pt) after translation: page is the path without the locale.
export function injectSearchCopy(source, locale, page) {
  const html = page === '/' ? source : applySearchMeta(source, locale, page);
  if (INFO_COPY_PAGES[page]) return injectInfoCopy(html, locale, page);
  if (page === '/') return injectHomeCopy(html, locale);
  if (page === '/challenge') return injectChallengeCopy(html, locale);
  if (page === '/challenge/library') return injectLibraryPackLinks(html, locale);
  return html;
}

const PAGE_STYLE = `*{box-sizing:border-box}body{margin:0;background:#EC4F88;color:#1A1A1A;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}`
  + '.pack-page{width:min(100%,640px);margin:0 auto;padding:14px 14px 40px}'
  + '.pack-top{display:flex;flex-wrap:wrap;align-items:center;gap:0 8px;color:#1A1A1A;font-weight:900;font-size:14px}.pack-page .pack-top a{color:#1A1A1A;display:inline-flex;align-items:center;min-height:44px}'
  + '.pack-hero{margin:8px 0 16px;padding:20px 18px;background:#FFEAF1;border:3px solid #1A1A1A;border-radius:18px;box-shadow:5px 5px 0 #D63A75}'
  + '.pack-hero p.eyebrow{margin:0 0 6px;font-size:12px;font-weight:900;letter-spacing:.08em}.pack-hero h1{margin:0 0 10px;font-size:clamp(22px,6vw,28px);line-height:1.35}.pack-hero p{margin:0;font-size:15px;line-height:1.75}'
  + '.pack-create{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;margin-top:14px;padding:12px 16px;border:2.5px solid #1A1A1A;border-radius:14px;background:#1A1A1A;color:#fff!important;box-shadow:4px 4px 0 #5BD4E8;font-size:16px;font-weight:900;text-decoration:none;text-align:center}'
  + '.pack-card{margin-top:14px;padding:16px 16px 8px;background:#fff;border:3px solid #1A1A1A;border-radius:18px}'
  + '.pack-langs{margin:14px 0 0;color:#1A1A1A;font-size:13px}.pack-page .pack-langs a{color:#1A1A1A;font-weight:800;margin-inline-end:12px;display:inline-flex;min-height:32px;align-items:center}'
  + '.pack-send{display:flex;flex-wrap:wrap;gap:10px;margin:4px 0 10px}.pack-page .pack-send a,.pack-send button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:88px;padding:8px 16px;border:2.5px solid #1A1A1A;border-radius:999px;background:#fff;color:#1A1A1A;font:inherit;font-size:15px;font-weight:900;text-decoration:none;cursor:pointer}.pack-send button[hidden]{display:none}'
  + '.pack-menu{display:flex;flex-wrap:wrap;justify-content:space-evenly;gap:0;margin:0 0 6px;padding:2px 0;background:#fff;border:2.5px solid #1A1A1A;border-radius:14px}.pack-page .pack-menu a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#1A1A1A;font-size:14px;font-weight:900;text-decoration:none;white-space:nowrap}'
  + '.pack-footer{margin-top:22px;color:#1A1A1A;font-size:12px;line-height:1.8}.pack-page .pack-footer a{color:#1A1A1A;margin-inline-end:12px;display:inline-flex;min-height:32px;align-items:center}';

// 2026-12-18（本人 OK・AdSense の直し）：10問パックのページと英西葡の読みものにも、上にメニューを置く。
const SITE_MENU = Object.freeze({
  ja: ['メニュー', [['/challenge-guide', '遊び方'], ['/challenge/library', 'お題一覧'], ['/guide/', '読みもの'], ['/about', 'About']]],
  en: ['Menu', [['/en/challenge-guide', 'How to play'], ['/en/challenge/library', 'Questions'], ['/en/guide/', 'Guides'], ['/en/about', 'About']]],
  es: ['Menú', [['/es/challenge-guide', 'Cómo jugar'], ['/es/challenge/library', 'Preguntas'], ['/es/guide/', 'Guías'], ['/es/about', 'Acerca de']]],
  pt: ['Menu', [['/pt/challenge-guide', 'Como jogar'], ['/pt/challenge/library', 'Perguntas'], ['/pt/guide/', 'Guias'], ['/pt/about', 'Sobre']]],
});
function siteMenu(locale, current = '') {
  const [label, links] = SITE_MENU[locale] || SITE_MENU.en;
  return `<nav class="pack-menu" data-site-menu aria-label="${escapeHtml(label)}">${links.map(([href, text]) => `<a href="${href}"${href === current ? ' aria-current="page"' : ''}>${escapeHtml(text)}</a>`).join('')}</nav>`;
}

// 2026-11-21 (Codex review #23): a pack page can be sent to a friend without making a quiz first.
const PACK_SEND_COPY = Object.freeze({
  ja: 'この10問を友だちに送る',
  en: 'Send these 10 questions to a friend',
  es: 'Envía estas 10 preguntas a un amigo',
  pt: 'Envie estas 10 perguntas a um amigo',
});
// 2026-11-22（Gemini 見直し19）：Instagram やメッセージに貼れるよう、リンクのコピーも置く
const PACK_COPY_LINK = Object.freeze({
  ja: ['リンクをコピー', 'コピーしました'],
  en: ['Copy link', 'Copied'],
  es: ['Copiar enlace', 'Enlace copiado'],
  pt: ['Copiar link', 'Link copiado'],
});

function packSendLinks(title, url, slug, locale) {
  const [copyLabel, copiedLabel] = PACK_COPY_LINK[locale] || PACK_COPY_LINK.en;
  const tagged = (method) => tagShareUrl(url, method, `pack_${slug}`);
  const copyUrl = escapeHtml(tagged('copy'));
  const socialUrl = (method) => escapeHtml(resultSocialUrl(method, `${title}\n${tagged(method)}`));
  return '<p class="pack-send">'
    + `<a href="${socialUrl('line')}" target="_blank" rel="noopener noreferrer">LINE</a> `
    + `<a href="${socialUrl('x')}" target="_blank" rel="noopener noreferrer">X</a> `
    + `<a href="${socialUrl('whatsapp')}" target="_blank" rel="noopener noreferrer">WhatsApp</a> `
    + `<button type="button" data-pack-copy="${copyUrl}" data-copied="${escapeHtml(copiedLabel)}" hidden>${escapeHtml(copyLabel)}</button>`
    + `</p><input type="text" data-pack-copy-fallback dir="ltr" aria-label="${escapeHtml(copyLabel)}" value="${copyUrl}" style="max-width:100%" readonly hidden><script defer src="/pack-send.js?v=20261125"></script>`;
}

const PACK_OG_LOCALE = Object.freeze({ ja: 'ja_JP', en: 'en_US', es: 'es_ES', pt: 'pt_BR' });

// 2026-12-05（F1 Codex 09）：questions を渡すと、その並び（作成の画面と同じ公開中のお題）で10問を出す
export function renderPackPage(slug, locale, questions = null) {
  const copy = SEARCH_COPY[locale];
  const seasonal = JA_ONLY_COPY[slug]; // 季節のパックとテーマ別の「○○編」は日本語だけ（ほかの言語のページ・代替言語のリンクを出さない）
  const pack = seasonal || copy.packs[slug];
  const pageLocales = seasonal ? ['ja'] : SEARCH_COPY_LOCALES;
  const ui = copy.ui;
  const title = pack.title + ui.titleSuffix;
  const url = packPageUrl(slug, locale);
  // 2026-11-27 (Codex review 11/26 #2-2): each pack has its own share image with its title and artwork (tools/build-pack-share-images.mjs).
  const image = ORIGIN + `/assets/pack-share/${locale}-${slug}.jpg?v=20261127`;
  const alternateOpenGraphLocales = pageLocales.filter((language) => language !== locale)
    .map((language) => `<meta property="og:locale:alternate" content="${PACK_OG_LOCALE[language]}">`).join('');
  const libraryPath = prefix(locale) + '/challenge/library';
  const createPath = `${prefix(locale)}/challenge?pack=${encodeURIComponent(slug)}`;
  const alternates = pageLocales.map((language) => `<link rel="alternate" hreflang="${language}" href="${packPageUrl(slug, language)}">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="${packPageUrl(slug, 'ja')}">`;
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': url + '#webpage', url, name: title, description: pack.description, inLanguage: locale,
        isPartOf: { '@type': 'WebSite', name: ui.siteName, url: ORIGIN + (prefix(locale) || '') + '/' } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: ui.siteName, item: ORIGIN + prefix(locale) + '/' },
        { '@type': 'ListItem', position: 2, name: ui.libraryName, item: ORIGIN + libraryPath },
        { '@type': 'ListItem', position: 3, name: pack.title, item: url },
      ] },
    ],
  }).replace(/[<>&\u2028\u2029]/g, (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
  const card = (heading, body) => `<section class="pack-card"><h2>${escapeHtml(heading)}</h2>${body}</section>`;
  const text = (value) => keepJaTail(inline(value), locale); // 2026-12-18：日本語は最後の4文字を折らない
  const list = (items) => `<ul>${items.map((item) => `<li>${text(item)}</li>`).join('')}</ul>`;
  const languages = pageLocales.filter((language) => language !== locale)
    .map((language) => `<a href="${packPagePath(slug, language)}" hreflang="${language}" lang="${language}">${escapeHtml(SEARCH_COPY[language].ui.languageName)}</a>`).join('');
  return '<!doctype html>\n'
    + `<html lang="${locale}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
    + `<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(pack.description)}"><meta name="robots" content="index, follow, max-image-preview:large">`
    + `<link rel="canonical" href="${url}">${alternates}`
    + `<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(pack.description)}"><meta property="og:url" content="${url}"><meta property="og:site_name" content="${escapeHtml(ui.siteName)}">`
    // 2026-11-21 (Codex review #3): Spanish and Portuguese pack pages use the same language image as their library page.
    // 2026-11-22（Gemini 見直し12）：言語・画像の種類と大きさ・説明、X 用の題・説明・画像も出す
    + `<meta property="og:locale" content="${PACK_OG_LOCALE[locale]}">${alternateOpenGraphLocales}`
    + `<meta property="og:image" content="${image}"><meta property="og:image:secure_url" content="${image}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escapeHtml(title)}">`
    + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(pack.description)}"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="${escapeHtml(title)}">`
    + '<link rel="icon" href="/favicon.ico">'
    + `<script type="application/ld+json">${structured}</script>`
    + (['ja', 'en'].includes(locale) ? '' : '<script>window.__WATACHAN_ANALYTICS_LOCALE_REVIEW_PENDING__=true;</script>')
    + '<script defer src="/analytics.js"></script>'
    + `<style>${PAGE_STYLE}${SHARED_STYLE}.pack-card h2{font-size:18px}</style></head>`
    + `<body><main class="pack-page wata-guide" data-native-copy data-pack-page="${slug}">`
    + siteMenu(locale)
    + `<nav class="pack-top" aria-label="${escapeHtml(ui.libraryName)}"><a href="${prefix(locale)}/">${escapeHtml(ui.siteName)}</a><span aria-hidden="true">›</span><a href="${libraryPath}">${escapeHtml(ui.libraryName)}</a><span aria-hidden="true">›</span><span aria-current="page">${escapeHtml(pack.title)}</span></nav>`
    + `<section class="pack-hero"><p class="eyebrow">${escapeHtml(ui.packEyebrow)}</p><h1>${escapeHtml(pack.title)}</h1><p>${text(pack.lead)}</p>`
    + `<a class="pack-create" href="${createPath}">${escapeHtml(ui.create)} ▶</a></section>`
    + card(ui.about, pack.body.map((item) => `<p>${text(item)}</p>`).join(''))
    + card(ui.questions, `<p>${text(ui.questionsLead)}</p>${packQuestionList(questions || (seasonal ? seasonalQuestions(slug) : PACK_QUESTIONS[slug][locale]), copy, locale, seasonal?.notes)}`
      + (locale === 'ja' && (questions || (seasonal ? seasonalQuestions(slug) : PACK_QUESTIONS[slug][locale])).some(({ id }) => PACK_STATS[id]) ? `<p class="wata-guide__source">${text(`％は、${PACK_STATS_PERIOD}に作られたクイズの集計です。出題者の答えが30件以上、友だちの回答が50回分以上あるお題だけに、多かった答えを出しています。だれが何を選んだかは出していません。`)}</p>` : ''))
    + card(ui.scenes, list(pack.scenes))
    + card(ui.tips, list(pack.tips))
    + card(ui.talk, `<p>${text(ui.talkLead)}</p>${list(pack.talk)}`)
    + card(ui.steps, `<p>${text(ui.stepsShort)}</p><p class="wata-guide__cta"><a href="${createPath}">${escapeHtml(ui.create)} ▶</a></p>`)
    + card(PACK_SEND_COPY[locale] || PACK_SEND_COPY.en, packSendLinks(pack.title, url, slug, locale))
    + card(ui.related, packLinks(locale, seasonal?.related || [...(locale === 'ja' ? THEME_FOR_PACK[slug] || [] : []), ...RELATED_PACKS[slug]]) + `<p><a href="${libraryPath}">${escapeHtml(ui.allPacks)}</a></p>`)
    + (locale === 'ja' ? card('このパックと一緒に読むなら', packGuidesJa(slug, seasonal?.guides)) : '')
    + (INTL_GUIDES[locale] ? card(INTL_GUIDES[locale].label, intlGuideLinks(locale, '')) : '')
    + (languages ? `<p class="pack-langs">${escapeHtml(ui.otherLanguages)}: ${languages}</p>` : '')
    + `<footer class="pack-footer">${ui.footer.map(([href, label]) => `<a href="${href}">${escapeHtml(label)}</a>`).join('')}<p>${escapeHtml(ui.footnote)}</p></footer>`
    + '</main></body></html>\n';
}

// 2026-11-27 (Codex review 11/26 #2-1): reading pages for the English, Spanish and Portuguese searches
// (/en/guide/, /es/guide/, /pt/guide/ and two articles each; English has a third one since 2026-12-05).
// Text: src/content/intl-guides.js. An article only some languages have gets hreflang for those languages only.
export const intlGuidePath = (locale, key) => `/${locale}/guide/` + (key ? INTL_GUIDES[locale].articles[key].slug : '');
export function intlGuidePaths() {
  return INTL_GUIDE_LOCALES.flatMap((locale) => [intlGuidePath(locale), ...intlGuideKeys(locale).map((key) => intlGuidePath(locale, key))]);
}
export function matchIntlGuide(path) {
  const match = /^\/(en|es|pt)\/guide(?:\/([a-z0-9-]+))?\/?$/.exec(path);
  if (!match || !INTL_GUIDES[match[1]]) return null;
  if (!match[2]) return { locale: match[1], key: null };
  const key = intlGuideKeys(match[1]).find((item) => INTL_GUIDES[match[1]].articles[item].slug === match[2]);
  return key ? { locale: match[1], key } : null;
}
export function intlGuideLinks(locale, heading) {
  const guide = INTL_GUIDES[locale];
  return (heading === '' ? '' : `<h2>${escapeHtml(guide.label)}</h2>`)
    + `<ul class="wata-guide__reading">${intlGuideKeys(locale).map((key) => `<li><a href="${intlGuidePath(locale, key)}">${escapeHtml(guide.articles[key].title)}</a></li>`).join('')}`
    + `<li><a href="${intlGuidePath(locale)}">${escapeHtml(guide.back)}</a></li></ul>`;
}
export function renderIntlGuide(locale, key) {
  const guide = INTL_GUIDES[locale];
  const copy = SEARCH_COPY[locale];
  const ui = copy.ui;
  const article = key ? guide.articles[key] : null;
  const title = article ? article.title : guide.indexTitle;
  const description = article ? article.description : guide.indexDescription;
  const path = intlGuidePath(locale, key);
  const url = ORIGIN + path;
  const image = ORIGIN + (locale === 'en' ? '/assets/ogp-challenge-en-v2.jpg?v=20261115-jpg' : `/assets/locale-share-v2/${locale}.jpg`);
  // Languages that have this page (every language has the index and the shared articles).
  const pageLanguages = INTL_GUIDE_LOCALES.filter((language) => !key || INTL_GUIDES[language].articles[key]);
  const alternates = pageLanguages.map((language) => `<link rel="alternate" hreflang="${language}" href="${ORIGIN + intlGuidePath(language, key)}">`).join('')
    + (pageLanguages.includes('en') ? `<link rel="alternate" hreflang="x-default" href="${ORIGIN + intlGuidePath('en', key)}">` : '');
  const crumbs = [[ui.siteName, ORIGIN + prefix(locale) + '/'], [guide.label, ORIGIN + intlGuidePath(locale)]].concat(article ? [[article.title, url]] : []);
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      article
        ? { '@type': 'Article', headline: article.title, description, inLanguage: locale, datePublished: article.published || '2026-11-27', dateModified: article.modified || article.published || '2026-11-27', mainEntityOfPage: url, image,
          // 2026-12-22（見直し ③23）：著者は、運営者情報の画面に出ている名前（英・西・葡の画面はローマ字）
          author: { '@type': 'Person', name: 'Chiaki Hirakawa', url: `${ORIGIN}${prefix(locale)}/legal` }, publisher: { '@type': 'Organization', name: 'STREET BOARD GAME', url: ORIGIN + '/' } }
        : { '@type': 'CollectionPage', name: title, url, inLanguage: locale,
          hasPart: intlGuideKeys(locale).map((item) => ({ '@type': 'Article', headline: guide.articles[item].title, url: ORIGIN + intlGuidePath(locale, item) })) },
      { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })) },
    ],
  }).replace(/[<>&\u2028\u2029]/g, (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
  const card = (body) => `<section class="pack-card">${body}</section>`;
  const createPath = prefix(locale) + '/challenge';
  const libraryPath = prefix(locale) + '/challenge/library';
  const body = article
    ? article.parts.map((part, index) => card(section(part, locale, key === 'questions') + (key === 'questions' && index === 0 ? `<p>${escapeHtml(intlStatsNote(locale))}</p>` : ''))).join('')
      + card(`<p class="wata-guide__cta"><a href="${createPath}">${escapeHtml(guide.playNow)} ▶</a></p><p><a href="${libraryPath}">${escapeHtml(guide.packsLink)}</a></p>`)
      + card(intlGuideLinks(locale))
    : (guide.indexParts || []).map((part) => card(section(part, locale))).join('')
      + card(`<ul class="wata-guide__packs">${intlGuideKeys(locale).map((item) => `<li><a href="${intlGuidePath(locale, item)}">${escapeHtml(guide.articles[item].title)}</a><span>${escapeHtml(guide.articles[item].description)}</span></li>`).join('')}</ul>`)
      + card(`<p class="wata-guide__cta"><a href="${createPath}">${escapeHtml(guide.playNow)} ▶</a></p><p><a href="${libraryPath}">${escapeHtml(guide.packsLink)}</a></p>`);
  // An article other languages do not have links to their guide lists instead.
  const languages = INTL_GUIDE_LOCALES.filter((language) => language !== locale)
    .map((language) => `<a href="${intlGuidePath(language, pageLanguages.includes(language) ? key : null)}" hreflang="${language}" lang="${language}">${escapeHtml(SEARCH_COPY[language].ui.languageName)}</a>`).join('');
  return '<!doctype html>\n'
    + `<html lang="${locale}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
    + `<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><meta name="robots" content="index, follow, max-image-preview:large">`
    + `<link rel="canonical" href="${url}">${alternates}`
    + `<meta property="og:type" content="${article ? 'article' : 'website'}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${url}"><meta property="og:site_name" content="${escapeHtml(ui.siteName)}">`
    + `<meta property="og:locale" content="${PACK_OG_LOCALE[locale]}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`
    + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${image}">`
    + '<link rel="icon" href="/favicon.ico">'
    + `<script type="application/ld+json">${structured}</script>`
    + (locale === 'en' ? '' : '<script>window.__WATACHAN_ANALYTICS_LOCALE_REVIEW_PENDING__=true;</script>')
    + '<script defer src="/analytics.js"></script>'
    + `<style>${PAGE_STYLE}${SHARED_STYLE}.pack-card h2{font-size:18px}</style></head>`
    + `<body><main class="pack-page wata-guide" data-native-copy data-intl-guide="${key || 'index'}">`
    + siteMenu(locale, key ? '' : `/${locale}/guide/`)
    + `<nav class="pack-top" aria-label="${escapeHtml(guide.label)}"><a href="${prefix(locale)}/">${escapeHtml(ui.siteName)}</a><span aria-hidden="true">›</span>`
    + (article ? `<a href="${intlGuidePath(locale)}">${escapeHtml(guide.label)}</a><span aria-hidden="true">›</span><span aria-current="page">${escapeHtml(article.title)}</span>` : `<span aria-current="page">${escapeHtml(guide.label)}</span>`)
    + '</nav>'
    + `<section class="pack-hero"><p class="eyebrow">${escapeHtml(guide.label)}</p><h1>${escapeHtml(article ? article.title : guide.label)}</h1><p>${inline(article ? article.lead : guide.indexLead)}</p>`
    + `<a class="pack-create" href="${createPath}">${escapeHtml(guide.playNow)} ▶</a></section>`
    + body
    + `<p class="pack-langs">${escapeHtml(ui.otherLanguages)}: ${languages}</p>`
    + `<footer class="pack-footer">${ui.footer.map(([href, label]) => `<a href="${href}">${escapeHtml(label)}</a>`).join('')}<p>${escapeHtml(ui.footnote)}</p></footer>`
    + '</main></body></html>\n';
}
