// 束の比べの中身（compare.mjs から分けた、束の文字だけを見る部分）。テストからも呼ぶ。
// 2026-12-04（Astra 見直し14）：まとまりの中の文と、まとまりの外の部品の境目をまたぐ並びの変化も見るようにした。
import { lineStarts } from './jstok.mjs';

export function sections(src) {
  const lines = src.split('\n');
  const starts = lineStarts(src).filter((l) => !l.inside && l.depth === 2 && /^ {2}\S/.test(l.text) && !/^ {2}[}\])]/.test(l.text)).map((l) => l.line);
  const out = [];
  let cur = { name: '(先頭)', stmts: [] };
  out.push(cur);
  starts.forEach((s, k) => {
    let e = (k + 1 < starts.length ? starts[k + 1] : lines.length) - 1;
    while (e > s && (lines[e].trim() === '' || /^\}\)\(\);?$/.test(lines[e]))) e--;
    const text = lines.slice(s, e + 1).map((x) => x.replace(/\s+$/, '')).join('\n');
    const m = text.match(/^ {2}\/\/ (?:\w+:)?([\w./@-]+\.(?:m?js|jsx|json))$/);
    if (m) { cur = { name: m[1], stmts: [] }; out.push(cur); return; }
    if (/^ {2}\/\//.test(text) && !text.includes('\n')) return;
    cur.stmts.push(text);
  });
  return out;
}

export const kindOf = (t) => {
  let m;
  if ((m = t.match(/^ {2}(?:async )?function\*? (\w+)\(/))) return { kind: 'function', name: m[1] };
  if ((m = t.match(/^ {2}(?:var|let|const) (\w+)\b/))) return { kind: 'decl', name: m[1] };
  return { kind: 'other', name: null };
};

// before・after は束の文字。group は「まとまり」のファイル（/ で終われば、その下の全部）。moved は置き場所を問わない宣言の名前。
export function compareBundles(beforeText, afterText, { group = [], moved = new Set() } = {}) {
  const inGroup = (name) => group.some((g) => (g.endsWith('/') ? name.startsWith(g) : name === g));
  const before = sections(beforeText);
  const after = sections(afterText);
  const problems = [];
  const details = [];
  const fail = (msg) => problems.push(msg);

  // 1. まとまりの外の部品は、中身も並びも同じ
  const libB = before.filter((s) => !inGroup(s.name));
  const libA = after.filter((s) => !inGroup(s.name));
  if (libB.map((s) => s.name).join('\n') !== libA.map((s) => s.name).join('\n')) fail('まとまりの外の部品の並びが違う');
  const libMap = new Map(libB.map((s) => [s.name, s.stmts.join('\n')]));
  for (const s of libA) if (libMap.get(s.name) !== s.stmts.join('\n')) fail('まとまりの外の部品の中身が違う: ' + s.name);

  // 2. まとまりの中の関数は、名前ごとに1文字も同じ
  const flat = (secs) => secs.filter((s) => inGroup(s.name)).flatMap((s) => s.stmts.map((t) => ({ t, file: s.name, ...kindOf(t) })));
  const gB = flat(before);
  const gA = flat(after);
  const fns = (arr, label) => {
    const m = new Map();
    for (const x of arr) if (x.kind === 'function') { if (m.has(x.name)) fail(`${label}に同じ名前の関数が2つ: ${x.name}`); m.set(x.name, x); }
    return m;
  };
  const fB = fns(gB, '前');
  const fA = fns(gA, '今');
  for (const [n, x] of fB) {
    if (!fA.has(n)) fail('関数がなくなった: ' + n);
    else if (fA.get(n).t !== x.t) fail('関数の中身が違う: ' + n);
  }
  for (const n of fA.keys()) if (!fB.has(n)) fail('関数が増えた: ' + n);

  // 3. まとまりの中の関数でない文は、並びも同じ（--moved の宣言は除く）
  const seq = (arr) => arr.filter((x) => x.kind !== 'function' && !moved.has(x.name)).map((x) => x.t);
  const sB = seq(gB);
  const sA = seq(gA);
  if (sB.join('\n\u0000') !== sA.join('\n\u0000')) {
    fail(`関数でない文の並びが違う（前 ${sB.length}・今 ${sA.length}）`);
    for (let k = 0; k < Math.max(sB.length, sA.length); k++) if (sB[k] !== sA[k]) { details.push(`  最初の違い #${k}\n  前: ${(sB[k] || '').slice(0, 160)}\n  今: ${(sA[k] || '').slice(0, 160)}`); break; }
  }

  // 4. まとまりの外の部品の境目もふくめた、1本の初期化の並び（2026-12-04 Astra 見直し14）。
  //    内側の文と外側の部品がそれぞれの中では同じ並びでも、入れかわると初期化の順番が変わるので、それも違いとして出す。
  const timeline = (secs) => secs.flatMap((s) => (inGroup(s.name)
    ? s.stmts.map((t) => ({ t, ...kindOf(t) })).filter((x) => x.kind !== 'function' && !moved.has(x.name)).map((x) => x.t)
    : [`  // ＝まとまりの外の部品：${s.name}`]));
  const tB = timeline(before);
  const tA = timeline(after);
  if (tB.join('\n\u0000') !== tA.join('\n\u0000')) {
    fail('まとまりの外の部品とまたぐ初期化の順番が違う');
    for (let k = 0; k < Math.max(tB.length, tA.length); k++) if (tB[k] !== tA[k]) { details.push(`  最初の違い #${k}\n  前: ${(tB[k] || '').slice(0, 160)}\n  今: ${(tA[k] || '').slice(0, 160)}`); break; }
  }

  // 移した宣言は、前と今で同じ文
  const declB = new Map(gB.filter((x) => moved.has(x.name)).map((x) => [x.name, x.t]));
  const declA = new Map(gA.filter((x) => moved.has(x.name)).map((x) => [x.name, x.t]));
  for (const n of moved) {
    if (!declB.has(n)) fail('前にない宣言: ' + n);
    else if (!declA.has(n)) fail('今にない宣言: ' + n);
    else if (declA.get(n) !== declB.get(n)) fail('宣言の中身が違う: ' + n);
  }
  const perFile = new Map();
  for (const x of fA.values()) perFile.set(x.file, (perFile.get(x.file) || 0) + 1);
  return { problems, details, stats: { functions: [fB.size, fA.size], statements: [sB.length, sA.length], libraries: [libB.length, libA.length], perFile } };
}
