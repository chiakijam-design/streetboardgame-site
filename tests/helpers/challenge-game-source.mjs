// クイズの画面のソース（入口 challenge_game.js と、作り直し W2 で分けた src/challenge-game/ のファイル）を読む。
// 2026-12-04（W2）：challenge_game.js を文字列で読む単体テストは、読み先をここに向け直した（期待する中身は変えない）。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPLIT_DIR = 'src/challenge-game';

function splitFiles(dir) {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return splitFiles(rel);
    return /\.js$/.test(entry.name) ? [rel] : [];
  });
}

// [ファイルの場所, 中身] の一覧（入口が先）
export function challengeGameSources() {
  return ['challenge_game.js', ...splitFiles(SPLIT_DIR)].map((file) => [file, readFileSync(path.join(ROOT, file), 'utf8')]);
}

// 全部をつないだ文字列
export function challengeGameSource() {
  return challengeGameSources().map(([, text]) => text).join('\n');
}
