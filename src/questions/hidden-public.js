// 2026-11-21 (Codex review #15): public pages that print question text and choices
// (library catalog, pack pages, guide examples) are built ahead of time. Each
// question carries data-qid; at request time the Worker removes the ones that are
// hidden in the review catalog, so a hidden question disappears everywhere.
const CACHE_MS = 60 * 1000;
let cached = { at: 0, ids: null };

// 2026-12-04（Astra 見直し03）：返す値は3通り。
// - Set：読めた非公開のお題（0件なら空の Set）
// - 空の Set：D1 がつながっていない環境（手元の試験）。前もって作ったページは審査済みの既定のお題だけなので、隠すものはない
// - null：D1 はあるが、まだ一度も読めていない（状態が分からない）。ページはお題の部分だけを出さず、部屋の作成は止めてやり直してもらう
export async function hiddenQuestionIds(env, now = Date.now()) {
  if (cached.ids && now - cached.at < CACHE_MS) return cached.ids;
  const db = env?.REMOTE_DB;
  if (typeof db?.prepare !== 'function') return cached.ids || new Set();
  try {
    const result = await db.prepare("SELECT question_id FROM question_catalog WHERE status <> 'approved'").all();
    if (result) cached = { at: now, ids: new Set((result.results || []).map((row) => String(row.question_id))) };
  } catch (error) {
    // お題の表がまだない DB（作りたての DB）は、審査したお題がない＝非公開は0件。
    if (/no such table/i.test(String(error?.message || error || ''))) cached = { at: now, ids: new Set() };
    // それ以外の失敗は、最後に読めた一覧を使う。一度も読めていなければ状態不明（null）。
  }
  return cached.ids;
}

// ids が null（状態が分からない）ときは、お題の行（data-qid）を全部出さない。見出し・解説はそのまま残す。
export function stripHiddenQuestions(html, ids) {
  if (!html || !html.includes('data-qid=')) return html;
  if (ids === null) return recountLibraryCatalog(html.replace(/<li data-qid="([^"]+)"[^>]*>[\s\S]*?<\/li>/g, ''));
  if (!ids || !ids.size) return html;
  return recountLibraryCatalog(html.replace(/<li data-qid="([^"]+)"[^>]*>[\s\S]*?<\/li>/g, (item, id) => (ids.has(id) ? '' : item)));
}

// 2026-11-27（Codex 見直し 11/26 ①-8）：非公開のお題を消したあとも、お題一覧の「全N問」・分類ごとの「（N問）」・
// 目次の数は組み立てたときのままだった（全158問と書いて119問だけ並ぶ）。残った行から数え直し、空の分類は目次ごと外す。
export function recountLibraryCatalog(html) {
  if (!html.includes('library-catalog__category')) return html;
  const counts = new Map();
  let out = html.replace(/<details class="library-catalog__category" id="(library-category-\d+)">([\s\S]*?)<\/details>/g, (block, id, inner) => {
    const count = (inner.match(/<li data-qid=/g) || []).length;
    counts.set(id, count);
    if (!count) return '';
    return block.replace(/(<summary><h3>[^<]*?（)\d+(問）<\/h3>)/, `$1${count}$2`);
  });
  out = out.replace(/<li><a href="#(library-category-\d+)">([^<]*?（)\d+(問）)<\/a><\/li>/g, (item, id, head, tail) => {
    if (!counts.has(id)) return item;
    return counts.get(id) ? `<li><a href="#${id}">${head}${counts.get(id)}${tail}</a></li>` : '';
  });
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return counts.size ? out.replace(/(収録しているお題の一覧（全)\d+(問）)/, `$1${total}$2`) : out;
}

// 2026-11-27（①-11）：10問パックのページは予備のお題まで並べて組み立てる。非公開を除いたあと、先頭の count 問だけを残す
// 予備も足りず count 問に届かないときは、いま載っている数と、作成のときはほかのお題でそろえることを書く。
const PACK_SHORT_NOTE = {
  ja: (n) => `いまは${n}問を載せています（一部のお題を見直し中です）。クイズを作るときは、ほかのお題を足して10問にそろえます。`,
  en: (n) => `${n} questions are listed right now (some are under review). When you make the quiz, other questions fill it up to 10.`,
  es: (n) => `Ahora se muestran ${n} preguntas (algunas están en revisión). Al crear el quiz, otras preguntas completan las 10.`,
  pt: (n) => `No momento, ${n} perguntas estão listadas (algumas estão em revisão). Ao criar o quiz, outras perguntas completam as 10.`,
};
// 2026-12-04（Astra 見直し10）：パックのお題が1問も残らないときは、作成の画面・開始の処理と同じく「このパックは使えない」と書く
// （ほかのお題で補って始めるのは1〜9問のときだけ。src/challenge/packs.js の packStartPlan）。
const PACK_EMPTY_NOTE = {
  ja: 'いまはこのパックのお題をすべて見直し中のため、このパックからはクイズを作れません。ほかのお題ではクイズを作れます。',
  en: 'All questions in this pack are under review right now, so this pack cannot be used to make a quiz. You can still make a quiz with other questions.',
  es: 'Ahora todas las preguntas de este paquete están en revisión, así que no se puede usar para crear un quiz. Puedes crear un quiz con otras preguntas.',
  pt: 'No momento, todas as perguntas deste pacote estão em revisão, então ele não pode ser usado para criar um quiz. Você ainda pode criar um quiz com outras perguntas.',
};
export function trimPackQuestions(html, count = 10) {
  if (!html || !html.includes('data-pack-page=')) return html;
  const locale = (html.match(/<html\b[^>]*\blang="([a-z]{2})/i)?.[1] || 'ja').toLowerCase();
  return html.replace(/(<ol class="wata-guide__questions">)([\s\S]*?)(<\/ol>)/, (all, open, items, close) => {
    let kept = 0;
    const list = open + items.replace(/<li\b[\s\S]*?<\/li>/g, (item) => (kept++ < count ? item : '')) + close;
    const shown = Math.min(kept, count);
    if (shown >= count) return list;
    const note = shown === 0 ? (PACK_EMPTY_NOTE[locale] || PACK_EMPTY_NOTE.en) : (PACK_SHORT_NOTE[locale] || PACK_SHORT_NOTE.en)(shown);
    return `${list}<p class="pack-short-note" data-testid="pack-short-note">${note}</p>`;
  });
}

export function resetHiddenQuestionCache() { cached = { at: 0, ids: null }; }
