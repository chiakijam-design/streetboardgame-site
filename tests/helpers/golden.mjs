// 2026-12-04（作り直しの安全網 P0-W）：「今の動き」を golden（記録した正解）として固めるための共通の部品。
// - compareGolden：tests/golden/<名前>.json と比べる。UPDATE_GOLDEN=1 のときだけ書き直す。
// - diskAssets：リポジトリのファイルをそのまま配る偽の ASSETS（Cloudflare の静的ファイル配りを簡単にまねたもの）。
// - migratedD1：migrations/ を番号順に全部入れた、メモリの中の偽の D1（node:sqlite）。
// - fixedClock：Date.now を決まった時刻に止める（テストが自分で進める）。
// 動きを変える直しで golden がずれたときは、差分を読んで「意図した変化だけ」と確かめてから
//   UPDATE_GOLDEN=1 node --test tests/unit/<ファイル>.test.mjs
// で書き直し、tests/golden/ の差分も同じ PR に入れる（docs/refactor/test-map.md）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GOLDEN_DIR = path.join(ROOT, 'tests', 'golden');

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

// golden を書き直す合図（文書の「UPDATE_GOLDEN=1」と同じ値。docs-drift のテストが照らし合わせる）。
const GOLDEN_UPDATE = { UPDATE_GOLDEN: '1' };

export function compareGolden(name, actual) {
  const file = path.join(GOLDEN_DIR, `${name}.json`);
  const text = JSON.stringify(actual, null, 2) + '\n';
  if (process.env.UPDATE_GOLDEN === GOLDEN_UPDATE.UPDATE_GOLDEN) {
    mkdirSync(GOLDEN_DIR, { recursive: true });
    writeFileSync(file, text);
    return;
  }
  assert.ok(existsSync(file), `tests/golden/${name}.json がない。UPDATE_GOLDEN=1 で作る`);
  const expected = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(actual, expected,
    `今の応答が tests/golden/${name}.json と違う。動きを変えないはずの直しなら直しのほうを見直す。`
    + '意図した変化なら UPDATE_GOLDEN=1 で書き直して差分を PR に入れる');
}

// 乱数の値（部屋のコード・鍵・UUID など）を、出てきた順の番号に置きかえる。
export function createMasker() {
  const seen = new Map();
  const counters = new Map();
  return function mask(kind, value) {
    const key = kind + ':' + value;
    if (!seen.has(key)) {
      const next = (counters.get(kind) || 0) + 1;
      counters.set(kind, next);
      seen.set(key, `<${kind}#${next}>`);
    }
    return seen.get(key);
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

// .assetsignore（gitignore と同じ書き方）に書いたファイルは本番に上げないので、偽の ASSETS でも 404 にする。
function assetsIgnoreMatcher() {
  const rules = readFileSync(path.join(ROOT, '.assetsignore'), 'utf8').split(/\r?\n/)
    .map((line) => line.trim()).filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const directory = line.endsWith('/');
      let pattern = line.replace(/\/$/, '');
      const anyLevel = pattern.startsWith('**/') || !pattern.includes('/');
      pattern = pattern.replace(/^\*\*\//, '');
      const body = pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*');
      return new RegExp(`${anyLevel ? '(?:^|/)' : '^'}${body}${directory ? '/' : '(?:/|$)'}`);
    });
  return (relative) => rules.some((rule) => rule.test(relative));
}

// 本物の Workers の静的ファイル配り（auto-trailing-slash）を簡単にまねる：
// 「/x/」は x/index.html、「/x」は x → x.html → x/index.html の順に探す。見つからなければ 404。
// 本物と違う所（ETag・307 の転送・圧縮など）は golden に入れない。
export function diskAssets() {
  const ignored = assetsIgnoreMatcher();
  return {
    async fetch(input) {
      const request = input instanceof Request ? input : new Request(input);
      // 本物の静的ファイル配りも GET・HEAD 以外は 405。
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method Not Allowed', { status: 405, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      const absolute = path.resolve(ROOT, '.' + pathname);
      if (path.relative(ROOT, absolute).startsWith('..')) return new Response('Forbidden', { status: 403 });
      const candidates = pathname.endsWith('/')
        ? [path.join(absolute, 'index.html')]
        : [absolute, absolute + '.html', path.join(absolute, 'index.html')];
      for (const candidate of candidates) {
        let isFile = false;
        try { isFile = statSync(candidate).isFile(); } catch { /* ない */ }
        if (!isFile || ignored(path.relative(ROOT, candidate).split(path.sep).join('/'))) continue;
        const data = await readFile(candidate);
        return new Response(request.method === 'HEAD' ? null : data, {
          status: 200,
          headers: {
            'content-type': MIME[path.extname(candidate).toLowerCase()] || 'application/octet-stream',
            'cache-control': 'public, max-age=0, must-revalidate',
          },
        });
      }
      return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    },
  };
}

export function migrationFiles() {
  return readdirSync(path.join(ROOT, 'migrations')).filter((name) => name.endsWith('.sql')).sort();
}

// 本番の D1 と同じ表（migrations/ を全部入れたもの）を、メモリの中に作る。
// SQL の中の 'now'（移行で入れる行の時刻・日ごとの数の仕掛け）は、本当の今ではなく Date.now を読む関数に
// 置きかえる。本番では本当の今、テストでは fixedClock で止めた今になるだけで、意味は同じ。
export function migratedD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.function('golden_now', { deterministic: false }, () => new Date(Date.now()).toISOString().replace('T', ' ').replace('Z', ''));
  for (const name of migrationFiles()) {
    sqlite.exec(readFileSync(path.join(ROOT, 'migrations', name), 'utf8').replace(/'now'/g, 'golden_now()'));
  }
  return { sqlite, db: d1Adapter(sqlite) };
}

export function d1Adapter(sqlite) {
  const statement = (sql) => {
    const prepared = sqlite.prepare(sql);
    let bindings = [];
    const api = {
      bind(...values) { bindings = values; return api; },
      async first(column) {
        const row = prepared.get(...bindings) || null;
        return column && row ? row[column] : row;
      },
      async all() { return { results: prepared.all(...bindings), success: true, meta: {} }; },
      async run() {
        // RETURNING つきの文は行を返す（rate-limit.js が first() で使う）。run() は変わった行の数だけ。
        const result = prepared.run(...bindings);
        return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
      },
      async raw() { return prepared.all(...bindings).map((row) => Object.values(row)); },
    };
    return api;
  };
  // 本物の D1 と同じく、一括（batch）は1つずつ順に流す（2026-12-05：同時に2つの一括が来ても取引が入れ子にならないように）
  let batchQueue = Promise.resolve();
  return {
    prepare: statement,
    batch(statements) {
      const run = batchQueue.then(async () => {
        const results = [];
        sqlite.exec('BEGIN');
        try {
          for (const item of statements) results.push(await item.run());
          sqlite.exec('COMMIT');
        } catch (error) {
          sqlite.exec('ROLLBACK');
          throw error;
        }
        return results;
      });
      batchQueue = run.catch(() => {});
      return run;
    },
    async exec(sql) { sqlite.exec(sql); return { count: 1 }; },
  };
}

// 表の中身を、決まった順に並べて取り出す（golden 用）。
export function dumpTable(sqlite, table, orderBy) {
  return sqlite.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all().map((row) => ({ ...row }));
}

// Date.now を止める。テストの中で clock.set / clock.advance で進める。
export function fixedClock(start) {
  const original = Date.now;
  let now = start;
  Date.now = () => now;
  return {
    get now() { return now; },
    set(value) { now = value; },
    advance(ms) { now += ms; return now; },
    restore() { Date.now = original; },
  };
}

// 外への通信を止める（golden のテストが本物のサービスを呼ばないように）。
export function blockNetwork() {
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    throw new Error(`golden のテストから外へ通信しようとした：${input instanceof Request ? input.url : String(input)}`);
  };
  return () => { globalThis.fetch = original; };
}
