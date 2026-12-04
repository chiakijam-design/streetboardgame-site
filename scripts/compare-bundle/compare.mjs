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
//   4. まとまりの外の部品の境目もふくめた1本の初期化の並びも同じ（内と外が入れかわったら違い・2026-12-04 Astra 見直し14）
//   比べる中身は compare-core.mjs（テストからも呼ぶ）。
// 同じなら終わりの値 0、違えば 1。
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { compareBundles } from './compare-core.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const BASE = opt('--base', 'origin/main');
const ENTRY = opt('--entry', 'challenge_game.js');
const GROUP = opt('--group', 'challenge_game.js,src/challenge-game/').split(',').filter(Boolean);
const MOVED = new Set(opt('--moved', '').split(',').filter(Boolean));
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const SETTINGS = { bundle: true, format: 'iife', target: ['es2018'], minify: false, legalComments: 'none', write: false, logLevel: 'error', absWorkingDir: ROOT };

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

const result = compareBundles(await bundle(true), await bundle(false), { group: GROUP, moved: MOVED });
for (const problem of result.problems) console.log('× ' + problem);
for (const detail of result.details) console.log(detail);
const { stats } = result;
console.log(`基準 ${BASE}・入口 ${ENTRY}・まとまり ${GROUP.join(' ')}`);
console.log(`関数 ${stats.functions[0]} → ${stats.functions[1]}・関数でない文 ${stats.statements[0]} → ${stats.statements[1]}・移した宣言 ${MOVED.size}・まとまりの外の部品 ${stats.libraries[0]} → ${stats.libraries[1]}`);
console.log('ファイルごとの関数の数: ' + [...stats.perFile].map(([f, c]) => `${f}=${c}`).join(' '));
console.log(result.problems.length ? `違い ${result.problems.length} 件` : '○ 同じ働き（関数は名前ごとに1文字も同じ・関数でない文の並びも同じ・外の部品とまたぐ初期化の順番も同じ・まとまりの外の部品も同じ）');
process.exit(result.problems.length ? 1 : 0);
