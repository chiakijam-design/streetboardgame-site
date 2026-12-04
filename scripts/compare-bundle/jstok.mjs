// 小さな JavaScript の字句の読み取り（作り直し W2・W4 の束の比べで使う。scripts/compare-bundle/compare.mjs から読む）。
// 文字列・テンプレート（${} の入れ子）・正規表現・コメントを読み分け、括弧の深さを付ける。
const BEFORE_EXPR = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'extends']);
export const KEYWORDS = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'return', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'async', 'await', 'of', 'null', 'true', 'false', 'undefined', 'static', 'get', 'set', 'from', 'as']);
const ID = /[A-Za-z0-9_$\u0080-￿]/;

export function tokenize(src) {
  const toks = [];
  let i = 0;
  let depth = 0;
  const tpl = []; // ${ を開いたときの深さ
  let last = null;
  const push = (type, value, start) => {
    const t = { type, value, start, end: i, depth };
    toks.push(t);
    if (type !== 'comment') last = t;
    return t;
  };
  const regexOk = () => {
    if (!last) return true;
    if (last.type === 'name') return BEFORE_EXPR.has(last.value);
    if (last.type === 'punct') return !(last.value === ')' || last.value === ']' || last.value === '}');
    return false;
  };
  const scanTemplate = (start) => {
    // i は ` の次か } の次。` で終わるか ${ で止まる
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { i++; push('template', src.slice(start, i), start); return; }
      if (c === '$' && src[i + 1] === '{') { i += 2; push('template', src.slice(start, i), start); depth++; tpl.push(depth); return; }
      i++;
    }
    throw new Error('テンプレートが閉じていない ' + start);
  };
  while (i < src.length) {
    const c = src[i];
    const start = i;
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; push('comment', src.slice(start, i), start); continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) throw new Error('コメントが閉じていない'); i = e + 2; push('comment', src.slice(start, i), start); continue; }
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) { if (src[i] === '\\') i++; if (src[i] === '\n') throw new Error('文字列が行をまたぐ ' + start); i++; }
      i++; push('string', src.slice(start, i), start); continue;
    }
    if (c === '`') { i++; scanTemplate(start); continue; }
    if (c === '/' && regexOk()) {
      i++; let cls = false;
      while (i < src.length) {
        const d = src[i];
        if (d === '\\') { i += 2; continue; }
        if (d === '\n') throw new Error('正規表現が行をまたぐ ' + start + ' ' + src.slice(start, start + 40));
        if (d === '[') cls = true; else if (d === ']') cls = false; else if (d === '/' && !cls) { i++; break; }
        i++;
      }
      while (i < src.length && /[a-z]/.test(src[i])) i++;
      push('regex', src.slice(start, i), start); continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) { i++; while (i < src.length && /[0-9A-Za-z_.]/.test(src[i])) i++; push('num', src.slice(start, i), start); continue; }
    if (ID.test(c)) { while (i < src.length && ID.test(src[i])) i++; push('name', src.slice(start, i), start); continue; }
    if (c === '.' && src[i + 1] === '.' && src[i + 2] === '.') { i += 3; push('punct', '...', start); continue; }
    if (c === '{' || c === '(' || c === '[') { i++; push('punct', c, start); depth++; continue; }
    if (c === '}' && tpl.length && tpl[tpl.length - 1] === depth) { tpl.pop(); depth--; i++; scanTemplate(start); continue; }
    if (c === '}' || c === ')' || c === ']') { depth--; i++; push('punct', c, start); continue; }
    i++; push('punct', c, start);
  }
  if (depth !== 0 || tpl.length) throw new Error('括弧の数が合わない depth=' + depth);
  return toks;
}

// 参照している名前（「.名前」のプロパティとキーワードは外す）
export function referencedNames(src) {
  const toks = tokenize(src);
  const out = new Set();
  let prev = null;
  for (const t of toks) {
    if (t.type === 'comment') continue;
    if (t.type === 'name' && !KEYWORDS.has(t.value) && !(prev && prev.type === 'punct' && prev.value === '.')) out.add(t.value);
    prev = t;
  }
  return out;
}

// 各行の頭が「文字列・テンプレート・コメントの外」で、深さがいくつかを返す
export function lineStarts(src) {
  const toks = tokenize(src);
  const res = [];
  let ti = 0;
  let pos = 0;
  const lines = src.split('\n');
  let depth = 0;
  for (let li = 0; li < lines.length; li++) {
    // pos の位置より前に始まって pos をまたぐトークンがあれば中
    while (ti < toks.length && toks[ti].end <= pos) { const t = toks[ti]; depth = (t.type === 'punct' && '{(['.includes(t.value)) || (t.type === 'template' && t.value.endsWith('${')) ? t.depth + 1 : t.depth; ti++; }
    const inside = ti < toks.length && toks[ti].start < pos;
    res.push({ line: li, text: lines[li], inside, depth });
    pos += lines[li].length + 1;
  }
  return res;
}
