// 2026-12-04（Astra 見直し14）：束の比べが、まとまりの中の文と外の部品の初期化の入れかわりを見落とさないこと。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { compareBundles } from '../../scripts/compare-bundle/compare-core.mjs';

async function bundleOf(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'astra-compare-'));
  try {
    for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
    const result = await build({ entryPoints: ['./entry.js'], bundle: true, format: 'iife', target: ['es2018'], minify: false, legalComments: 'none', write: false, logLevel: 'error', absWorkingDir: dir });
    return result.outputFiles[0].text;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const LIB = "globalThis.libraryValue = 1;\nconsole.log('library ready');\n";
const INNER = "export const seen = globalThis.libraryValue;\nconsole.log('inner', seen);\n";

test('14：内側の初期化と外側の部品の初期化だけを入れかえると、違いとして出る', async () => {
  const before = await bundleOf({ 'entry.js': "import './lib.js';\nimport './inner.js';\n", 'lib.js': LIB, 'inner.js': INNER });
  const after = await bundleOf({ 'entry.js': "import './inner.js';\nimport './lib.js';\n", 'lib.js': LIB, 'inner.js': INNER });
  const result = compareBundles(before, after, { group: ['entry.js', 'inner.js'] });
  assert.ok(result.problems.includes('まとまりの外の部品とまたぐ初期化の順番が違う'), result.problems.join('\n'));
  // 前の確かめ（内側だけの並び・外側だけの並び）では違いが出ない場面であることも確かめる
  assert.equal(result.problems.some((problem) => problem.startsWith('関数でない文の並び')), false);
  assert.equal(result.problems.some((problem) => problem.startsWith('まとまりの外の部品の並び')), false);
});

test('14：同じ束なら違いは0件', async () => {
  const files = { 'entry.js': "import './lib.js';\nimport './inner.js';\n", 'lib.js': LIB, 'inner.js': INNER };
  const result = compareBundles(await bundleOf(files), await bundleOf(files), { group: ['entry.js', 'inner.js'] });
  assert.deepEqual(result.problems, []);
});

test('14：関数の宣言だけを別のファイルへ移すのは違いにしない（置き場所は問わない）', async () => {
  const before = await bundleOf({
    'entry.js': "import './lib.js';\nfunction helper() { return 1; }\nglobalThis.result = helper();\n",
    'lib.js': LIB,
  });
  const after = await bundleOf({
    'entry.js': "import './lib.js';\nimport { helper } from './helper.js';\nglobalThis.result = helper();\n",
    'helper.js': 'export function helper() { return 1; }\n',
    'lib.js': LIB,
  });
  const result = compareBundles(before, after, { group: ['entry.js', 'helper.js'] });
  assert.deepEqual(result.problems, []);
});
