// 作り直し W2・W4 の確かめ：ブラウザに出す束が、前（git の基準）と今で同じ働きかを、縮めない束で1文字ずつ比べる。
// 2026-12-04（本人OK：golden のキーの印を伏せる代わりに、束の中身はこれで見る）。分け方は docs/refactor/wata-split.md。
//
// 使い方（リポジトリの一番上で）:
//   node scripts/compare-bundle/compare.mjs [--base origin/main] [--entry challenge_game.js]
//     [--group challenge_game.js,src/challenge-game/] [--moved 名前,名前,...]
//
// - 前の束：--base の git のコミットのファイルだけで、本番と同じ esbuild の設定（minify だけ外す）で束ねる（作業中のファイルは使わない）。
// - 今の束：作業中のファイルで同じように束ねる。
// - 比べ方：
//   1. 「まとまり」（--group に入るファイル。前と今でファイルの分け方が違ってよい所）の外の部品は、中身も並びも同じ
//   2. まとまりの中の関数は、名前ごとに1文字も同じ（関数は宣言が先に読まれるので、置き場所は問わない）
//   3. まとまりの中の関数でない文（定数・変数・起動時に動く文）は、並びも同じ。
//      ただし --moved に書いた宣言（ただの値の定数と、それを書きかえる関数といっしょに移した変数）は、同じ文が別の所にあればよい
// 同じなら終わりの値 0、違えば 1。
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { lineStarts } from './jstok.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const BASE = opt('--base', 'origin/main');
const ENTRY = opt('--entry', 'challenge_game.js');
const GROUP = opt('--group', 'challenge_game.js,src/challenge-game/').split(',').filter(Boolean);
const MOVED = new Set(opt('--moved', '').split(',').filter(Boolean));
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const SETTINGS = { bundle: true, format: 'iife', target: ['es2018'], minify: false, legalComments: 'none', write: false, logLevel: 'error', absWorkingDir: ROOT };

const inGroup = (name) => GROUP.some((g) => (g.endsWith('/') ? name.startsWith(g) : name === g));

// git のコミットのファイルだけで束ねる（場所はリポジトリの一番上から見た形で持つ）
function gitPlugin(ref) {
  const show = (rel) => execFileSync('git', ['show', `${ref}:${rel}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return {
    name: 'git-ref',
    setup(b) {
      b.onResolve({ filter: /^\./ }, (a) => {
        if (a.namespace !== 'git' && a.kind !== 'entry-point') return undefined;
        const base = a.namespace === 'git' ? path.posix.dirname(a.importer) : '';
        return { path: path.posix.normalize(path.posix.join(base, a.path)), namespace: 'git' };
      });
      b.onLoad({ filter: /.*/, namespace: 'git' }, (a) => ({
        contents: show(a.path),
        loader: a.path.endsWith('.jsx') ? 'jsx' : a.path.endsWith('.json') ? 'json' : 'js',
        resolveDir: path.join(ROOT, path.posix.dirname(a.path)),
      }));
    },
  };
}

async function bundle(fromGit) {
  const result = fromGit
    ? await build({ ...SETTINGS, entryPoints: [`./${ENTRY}`], plugins: [gitPlugin(BASE)] })
    : await build({ ...SETTINGS, entryPoints: [ENTRY] });
  return result.outputFiles[0].text;
}

function sections(src) {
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
const kindOf = (t) => {
  let m;
  if ((m = t.match(/^ {2}(?:async )?function\*? (\w+)\(/))) return { kind: 'function', name: m[1] };
  if ((m = t.match(/^ {2}(?:var|let|const) (\w+)\b/))) return { kind: 'decl', name: m[1] };
  return { kind: 'other', name: null };
};

const before = sections(await bundle(true));
const after = sections(await bundle(false));
let problems = 0;
const fail = (msg) => { problems++; console.log('× ' + msg); };

const libB = before.filter((s) => !inGroup(s.name));
const libA = after.filter((s) => !inGroup(s.name));
if (libB.map((s) => s.name).join('\n') !== libA.map((s) => s.name).join('\n')) fail('まとまりの外の部品の並びが違う');
const libMap = new Map(libB.map((s) => [s.name, s.stmts.join('\n')]));
for (const s of libA) if (libMap.get(s.name) !== s.stmts.join('\n')) fail('まとまりの外の部品の中身が違う: ' + s.name);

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
const seq = (arr) => arr.filter((x) => x.kind !== 'function' && !MOVED.has(x.name)).map((x) => x.t);
const sB = seq(gB);
const sA = seq(gA);
if (sB.join('\n\u0000') !== sA.join('\n\u0000')) {
  fail(`関数でない文の並びが違う（前 ${sB.length}・今 ${sA.length}）`);
  for (let k = 0; k < Math.max(sB.length, sA.length); k++) if (sB[k] !== sA[k]) { console.log(`  最初の違い #${k}\n  前: ${(sB[k] || '').slice(0, 160)}\n  今: ${(sA[k] || '').slice(0, 160)}`); break; }
}
const declB = new Map(gB.filter((x) => MOVED.has(x.name)).map((x) => [x.name, x.t]));
const declA = new Map(gA.filter((x) => MOVED.has(x.name)).map((x) => [x.name, x.t]));
for (const n of MOVED) {
  if (!declB.has(n)) fail('前にない宣言: ' + n);
  else if (!declA.has(n)) fail('今にない宣言: ' + n);
  else if (declA.get(n) !== declB.get(n)) fail('宣言の中身が違う: ' + n);
}
const perFile = new Map();
for (const x of fA.values()) perFile.set(x.file, (perFile.get(x.file) || 0) + 1);
console.log(`基準 ${BASE}・入口 ${ENTRY}・まとまり ${GROUP.join(' ')}`);
console.log(`関数 ${fB.size} → ${fA.size}・関数でない文 ${sB.length} → ${sA.length}・移した宣言 ${MOVED.size}・まとまりの外の部品 ${libB.length} → ${libA.length}`);
console.log('ファイルごとの関数の数: ' + [...perFile].map(([f, c]) => `${f}=${c}`).join(' '));
console.log(problems ? `違い ${problems} 件` : '○ 同じ働き（関数は名前ごとに1文字も同じ・関数でない文の並びも同じ・まとまりの外の部品も同じ）');
process.exit(problems ? 1 : 0);
