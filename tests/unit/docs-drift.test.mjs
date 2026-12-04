// 2026-12-04（本人の指示・先輩のすすめ）：文書とコードはずれやすいので、文書に書いたことが今のコードにあるかを毎回確かめる。
// - 文書の中の `ファイルの場所` が、リポジトリにあるか（リポジトリの一番上、または文書と同じフォルダから見て）
// - 文書の中の NAME=値（例：LAST_MINUTE_DAYS=4）が、コードの中に同じ値で書かれているか
// 見る文書は DOCS（当時の記録の docs/history/ は見ない）。ずれていたら、コードに合わせて文書を直す（決まりを変えたなら本人に確かめる）。
// 文書を足したら DOCS にも足す。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = ['AGENTS.md', 'README.md', 'CODEX_PROJECT.md', 'DEPLOY_CLOUDFLARE.md', 'RESTORE_GUIDE.md', 'docs/README.md', 'docs/ADVERTISING_PLACEMENT_POLICY.md', 'docs/PRIVACY_OPERATIONS.md', 'docs/PRIVACY_INCIDENT_RESPONSE.md', 'docs/REGIONAL_PV_POLICY.md', 'docs/GLOBAL_PV_MEASUREMENT.md', 'docs/player-measurement.md', 'docs/play-daily-counts.md', 'docs/play-daily-actions.md', 'docs/RELEASE.md', 'docs/refactor/test-map.md', 'docs/refactor/wata-split.md'];
const CODE_EXT = /\.(js|mjs|cjs|py|json|jsonc|toml|ya?ml)$/i;
const SKIP_DIR = /^(dist|locale-pages|locale-assets|node_modules|docs\/history)\//;

const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const exists = (p) => fs.existsSync(path.join(ROOT, p));
let codeText = null;
const code = () => (codeText ??= tracked.filter((f) => CODE_EXT.test(f) && !SKIP_DIR.test(f) && exists(f)).map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n'));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pathsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const s = m[1].trim();
    if (/\s|^https?:|^[a-z]+:\/\/|[*<>{}$]|^\.\.?$|^-/.test(s)) continue;
    if (!/\.(md|mjs|js|cjs|py|json|jsonc|toml|ya?ml|sql|txt|css|html|sh)$|\/$/i.test(s)) continue; // ファイル・フォルダの場所らしいものだけ
    if (/^\/|^[a-z0-9-]+\.[a-z]{2,}\//i.test(s)) continue; // サイトの住所（/api/... や example.com/...）
    out.add(s.replace(/\/$/, '').replace(/^(\.\.?\/)+/, '')); // import の「../」は外して、リポジトリの中の場所として見る
  }
  return [...out];
}

function settingsIn(text) {
  const out = new Map();
  for (const m of text.matchAll(/\b([A-Z][A-Z0-9_]{2,})=([0-9][0-9.]*|[a-z][a-z0-9_-]*)(?![\w.])/g)) out.set(m[1] + '=' + m[2], [m[1], m[2]]);
  return [...out.values()];
}

for (const doc of DOCS) {
  test(`文書 ${doc} に書いたファイルがある`, () => {
    assert.ok(exists(doc), `${doc} がない（DOCS の一覧を直す）`);
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8');
    const dir = path.posix.dirname(doc);
    const missing = pathsIn(text).filter((p) => !SKIP_DIR.test(p + '/') && !exists(p) && !exists(path.posix.join(dir, p))
      && !tracked.some((f) => f.startsWith(p + '/') || (!p.includes('/') && f.endsWith('/' + p)))); // 名前だけのものは、どこかのフォルダにあればよい
    assert.deepEqual(missing, [], `${doc} に書いてあるのに見つからない場所（文書を今のコードに合わせて直す）`);
  });
  test(`文書 ${doc} に書いた設定の値がコードと同じ`, () => {
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8');
    const wrong = settingsIn(text).filter(([k, v]) => !new RegExp(`['"]?\\b${esc(k)}['"]?\\s*[:=]\\s*['"]?${esc(v)}(?![\\w.])`).test(code())).map(([k, v]) => `${k}=${v}`);
    assert.deepEqual(wrong, [], `${doc} の値がコードと違う（コードが正しければ文書を直す）`);
  });
}
