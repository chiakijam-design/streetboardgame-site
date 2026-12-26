// 手書きの読みもの（guide/*.html）のお題に、このサイトで実際に作られたクイズの集計を付ける（2026-12-26・Google の順位の見直しに合わせた直し）。
// pnpm run build の最初に、tools/build-answer-pages.mjs のあとで動く。数字は src/generated/answer-stats.js（載せる条件は「みんなの答え」と同じ）。
// - <li data-qid="番号"> … 集計があるお題だけ、行の最後に「いちばん多い答え」と「友だちが当てた割合」を出す。ないお題には何も出さない。
// - data-expect="high|low" … 本文で「当たりやすい」「外れやすい」例として出しているお題。数字と本文が食いちがったら組み立てを止める（本文を書き直す）。
// - <span data-hit-of="番号"> … 本文の中の「当てた割合」。
// - <div data-fact-rank> … そのページのお題のうち、よく当たった5つと、当たりにくかった5つ。
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { INTL_STATS_MAP } from '../src/content/intl-stats-map.js';
import { ANSWER_STATS, ANSWER_STATS_FROM, ANSWER_STATS_TO } from '../src/generated/answer-stats.js';

export const EXPECT_HIGH = 50; // 当てずっぽう（20%）の2.5倍以上
export const EXPECT_LOW = 35;
export const isHandWritten = (name) => name.endsWith('.html') && !/^(?:answers|data-|editorial-policy|daily-quiz|index\.)/.test(name);

const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nb = (html) => `<span class="nb">${html}</span>`;
const day = (value) => { const [y, m, d] = value.split('-').map(Number); return `${y}年${m}月${d}日`; };

export function questionFact(id, stats = ANSWER_STATS) {
  const row = stats[id];
  if (!row) return '';
  const [choice, share] = row[2][0];
  return `<span class="q-fact">${nb(`いちばん多い答え：${esc(choice)} ${share}%`)} ${nb(`友だちが当てた割合：${row[3]}%`)}</span>`;
}

function rankBlock(ids, stats) {
  const known = [...new Set(ids)].filter((id) => stats[id]).sort((a, b) => stats[b][3] - stats[a][3] || (a < b ? -1 : 1));
  if (known.length < 12) throw new Error('data-fact-rank：集計のあるお題が少なすぎます');
  const list = (items) => `<ul>${items.map((id) => `<li data-qid="${esc(id)}">${esc(stats[id][0])}　<b>${stats[id][3]}%</b></li>`).join('')}</ul>`;
  return `<div data-fact-rank><h3>よく当たった5つ</h3>${list(known.slice(0, 5))}<h3>当たりにくかった5つ</h3>${list(known.slice(-5).reverse())}</div>`;
}

export function applyGuideFacts(html, name = '', stats = ANSWER_STATS, period = [ANSWER_STATS_FROM, ANSWER_STATS_TO]) {
  let page = html.replace(/<span class="q-fact">(?:<span class="nb">[^<]*<\/span> ?)*<\/span>/g, '').replace(/\n *<p class="q-fact-source">[\s\S]*?<\/p>/g, '')
    .replace(/<div data-fact-rank>[\s\S]*?<\/div>/g, '<div data-fact-rank></div>');
  const ids = [...page.matchAll(/<li data-qid="([^"]+)"/g)].map((match) => match[1]);
  page = page.replace(/(<li data-qid="([^"]+)"( data-expect="(high|low)")?[^>]*>)([\s\S]*?)<\/li>/g, (item, open, id, attribute, expect, body) => {
    const hit = stats[id]?.[3];
    if (expect && hit !== undefined && (expect === 'high' ? hit < EXPECT_HIGH : hit > EXPECT_LOW)) {
      throw new Error(`guide/${name}：「${stats[id][0]}」は${expect === 'high' ? '当たりやすい' : '外れやすい'}例として出していますが、今の集計では ${hit}% です。例を入れかえてください`);
    }
    return `${open}${body}${questionFact(id, stats)}</li>`;
  });
  page = page.replace(/<span data-hit-of="([^"]+)">[^<]*<\/span>/g, (match, id) => {
    if (!stats[id]) throw new Error(`guide/${name}：本文に使っているお題 ${id} の数字がありません。本文を書き直してください`);
    return `<span data-hit-of="${id}">${stats[id][3]}%</span>`;
  });
  // 数字の説明は、数字が最初に出る一覧のすぐ下に1回だけ
  const first = page.indexOf('<span class="q-fact">');
  if (first >= 0) {
    const end = Math.min(...['</ul>', '</ol>'].map((tag) => { const at = page.indexOf(tag, first); return at < 0 ? Infinity : at + 5; }));
    page = page.slice(0, end) + `\n      <p class="q-fact-source">お題の下の数字は、${day(period[0])}〜${day(period[1])}にこのサイトで作られたクイズの集計です。5つから当てずっぽうに選ぶと、当たるのは20%。ほかのお題は<a href="/guide/answers">みんなの答え</a>、数え方は<a href="/guide/editorial-policy">編集方針</a>にあり⁠ま⁠す⁠。</p>` + page.slice(end);
  }
  return page.replace('<div data-fact-rank></div>', () => rankBlock(ids, stats));
}

export async function buildGuideFacts(folder = new URL('../guide/', import.meta.url)) {
  let count = 0;
  for (const name of (await readdir(folder)).filter(isHandWritten)) {
    const file = new URL(name, folder), before = await readFile(file, 'utf8'), after = applyGuideFacts(before, name);
    count += (after.match(/class="q-fact"/g) || []).length;
    if (after !== before) await writeFile(file, after);
  }
  return count;
}

// 外国語の「40の質問」に出す数字だけの小さい表：番号 → [いちばん多い答えが何番目か, その割合, 友だちが当てた割合]
export function intlStats(stats = ANSWER_STATS) {
  return Object.fromEntries(Object.entries(INTL_STATS_MAP).filter(([, id]) => stats[id]).map(([intl, id]) => {
    const [, , [[choice, share]], hit, choices] = stats[id], index = choices.indexOf(choice);
    if (index < 0) throw new Error(`${id}：いちばん多い答えが選択肢にありません`);
    return [intl, [index, share, hit]];
  }));
}

async function buildIntlStats() {
  const file = new URL('../src/generated/intl-answer-stats.js', import.meta.url);
  const text = '// tools/build-guide-facts.mjs が作る（手で直さない）。[いちばん多い答えが何番目か, 割合%, 友だちが当てた割合%]\n'
    + `export const INTL_STATS_FROM = '${ANSWER_STATS_FROM}';\nexport const INTL_STATS_TO = '${ANSWER_STATS_TO}';\n`
    + `export const INTL_ANSWER_STATS = Object.freeze({\n${Object.entries(intlStats()).map(([id, row]) => `  ${id}: ${JSON.stringify(row)},\n`).join('')}});\n`;
  if (await readFile(file, 'utf8').catch(() => '') !== text) await writeFile(file, text);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await buildIntlStats();
  console.log(`読みもののお題に付けた集計：${await buildGuideFacts()}`);
}
