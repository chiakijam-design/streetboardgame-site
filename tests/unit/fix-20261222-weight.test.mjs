// 2026-12-22（見直し ③26）：日本語の画面は軽い部品、ほかの言語は全部入りの部品を使い、日本語と英語の文は1字も変わらない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { jaBundlePlugin, pruneForJa, KEYED_TABLE_FILES } from '../../tools/ja-bundle.mjs';
import { CHALLENGE_GAME_FULL, CHALLENGE_GAME_JA } from '../../src/generated/build-scripts.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';

const root = new URL('../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const files = ['src/i18n', 'src/platform', 'src/challenge'].flatMap((folder) => readdirSync(new URL(folder, root)).filter((name) => name.endsWith('.js')).map((name) => `${folder}/${name}`));
const changed = files.filter((file) => pruneForJa(read(file), file) !== read(file) && !/legacy-ui-text|linked-paragraphs/.test(file));

test('③26：/challenge は軽い部品、ほかの33言語は全部入りの部品を読む。軽い方は半分ほど', () => {
  assert.ok(read('challenge.html').includes(`src="${CHALLENGE_GAME_JA}"`));
  assert.doesNotMatch(read('challenge.html'), new RegExp(CHALLENGE_GAME_FULL.replaceAll('.', '\\.')));
  for (const name of readdirSync(new URL('locale-pages/', root))) {
    const html = read('locale-pages/' + name);
    assert.ok(!html.includes('challenge_game-ja-'), name);
    if (/-challenge-[a-f0-9]{12}\.html$/.test(name)) assert.ok(html.includes(`src="${CHALLENGE_GAME_FULL}"`), name);
  }
  const size = (path) => gzipSync(readFileSync(new URL(path.slice(1), root))).length;
  assert.ok(size(CHALLENGE_GAME_JA) < size(CHALLENGE_GAME_FULL) * 0.6, `${size(CHALLENGE_GAME_JA)} / ${size(CHALLENGE_GAME_FULL)}`);
  assert.ok(statSync(new URL('assets/fonts/Yomogi-card.woff2', root)).size < 280_000);
});

test('③26：表から落とすのは日本語・英語以外の行だけで、日本語と英語の中身は同じ', async () => {
  assert.ok(changed.length >= 15, String(changed.length));
  for (const file of KEYED_TABLE_FILES) assert.ok(changed.includes(file), file);
  const load = async (plugins) => {
    const result = await build({ stdin: { contents: changed.map((file, index) => `export * as m${index} from './${file}';`).join('\n'), resolveDir: decodeURIComponent(root.pathname).replace(/^\/(?=[A-Z]:)/i, '') }, bundle: true, write: false, format: 'esm', plugins, logLevel: 'error' });
    return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
  };
  const [full, light] = [await load([]), await load([jaBundlePlugin])];
  let tables = 0;
  let light33 = 0; // 34言語の表のうち、日本語と英語だけになった数
  changed.forEach((file, index) => {
    const [a, b] = [full['m' + index], light['m' + index]];
    assert.deepEqual(Object.keys(b), Object.keys(a), file);
    for (const [name, value] of Object.entries(a)) {
      if (typeof value === 'function') { assert.equal(String(b[name]), String(value), `${file} ${name}`); continue; }
      if (!value || typeof value !== 'object' || !('ja' in value || 'en' in value)) continue;
      tables += 1;
      for (const locale of ['ja', 'en']) assert.deepEqual(b[name][locale], value[locale], `${file} ${name} ${locale}`);
      if (TARGET_LOCALES.every((key) => key in value) && Object.keys(b[name]).length <= 3) light33 += 1;
    }
  });
  assert.ok(tables >= 15 && light33 >= 14, `${tables} ${light33}`);
});
