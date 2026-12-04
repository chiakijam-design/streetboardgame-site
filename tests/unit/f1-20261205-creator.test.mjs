// 2026-12-05（F1 の見直し）：クイズを作る画面の直しを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { QUESTION_REPORT_COPY_LOCALES, questionReportCopy } from '../../src/i18n/question-report-copy.js';
import { GENERAL_CONSENT_COPY_LOCALES, generalConsentCopy } from '../../src/i18n/question-consent-copy.js';
import { challengeGameSource } from '../helpers/challenge-game-source.mjs';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('Codex 01: 審査の状態を読む前は同梱のお題を状態に入れず、読めないときは名前入りの開始画面に戻す', () => {
  const entry = read('challenge_game.js');
  assert.doesNotMatch(entry, /cards: quickStart && !quickStartHasDraft \? pickChallengeCards/);
  const boot = entry.slice(entry.indexOf('async function bootChallenge'), entry.indexOf('function startChallengeMode'));
  assert.match(boot, /question-catalog-unavailable', cards: \[\], answers: \[\], mode: state\.mode === 'creator-edit' \? 'create'/);
  const create = read('src/challenge-game/views/create.js');
  assert.match(create, /const preferredCard = questionCatalogReady \? allCards\.find/);
});

test('Codex 03: 下書きを消すと、名前を変えるだけの印と問題・答えも画面から消す', () => {
  const src = read('src/challenge-game/actions/creator.js');
  const body = src.slice(src.indexOf('function deleteCreatorDraft'), src.indexOf('async function createChallengeRoom'));
  assert.match(body, /renamingDraft: false, cards: \[\], answers: \[\]/);
});

test('Codex 04: ボードの更新で結果が取り替わっても、同じ回答の画像は最後まで受け取る。主催者は管理の中身ごと更新する', () => {
  const image = read('src/challenge-game/result-image.js');
  assert.match(image, /resultImageKey\(state\.result\) !== key/);
  assert.doesNotMatch(image, /state\.result !== result/);
  const board = read('src/challenge-game/views/board.js');
  assert.match(board, /if \(mode === 'manage' && state\.manageToken\) return refreshManageBoard/);
  assert.match(board, /participants: data\.participants \|\| \[\]/);
});

test('Codex 05: 通報の知らせはサーバーの結果（quarantined）どおり。文は全部の言語にある', () => {
  const entry = read('challenge_game.js');
  assert.match(entry, /reported\?\.quarantined === true/);
  assert.doesNotMatch(entry, /このお題を通報し、確認が終わるまで公開ライブラリから非公開にしますか/);
  assert.doesNotMatch(read('src/challenge-game/views/create.js'), /通報すると、このお題は確認が終わるまで/);
  assert.deepEqual([...QUESTION_REPORT_COPY_LOCALES].sort(), [...TARGET_LOCALES].sort());
  for (const locale of TARGET_LOCALES) {
    for (const key of ['confirm', 'received', 'notice']) assert.ok(questionReportCopy(locale, key)?.trim(), `${locale} ${key}`);
  }
});

test('Codex 15: 全体の掲載の印の説明は、実際の扱い（自作・編集は問題ごとの印）と同じ。全部の言語にある', () => {
  const create = read('src/challenge-game/views/create.js');
  assert.doesNotMatch(create, /ONのままなら、自作・編集した問題を掲載候補として運営へ送ります/);
  assert.equal((create.match(/generalConsentCopy\(currentLocale\)/g) || []).length, 2);
  assert.deepEqual([...GENERAL_CONSENT_COPY_LOCALES].sort(), [...TARGET_LOCALES].sort());
  for (const locale of TARGET_LOCALES) assert.match(generalConsentCopy(locale), /\S/);
  assert.match(generalConsentCopy('ja'), /^初期状態はONです。/);
  assert.match(read('DEPLOY_CLOUDFLARE.md'), /per-question checkbox, OFF by default/);
});

test('Gemini 2: 最後の問題で途中に未回答があると、答えを保存して最初の未回答へ移る', () => {
  const src = read('src/challenge-game/actions/participant.js');
  assert.match(src, /const gap = answeredQuestionCount\(state\.cards, answers\);\n\s+if \(gap < state\.cards\.length\)/);
  assert.doesNotMatch(src, /answers\.some\(\(answer\) => !Number\.isInteger\(answer\)\)\) return;/);
});

test('Gemini 7: 管理の記録の30日の期限は起動の最初から効く（storage.js で先に決める）', () => {
  assert.match(read('src/challenge-game/storage.js'), /^const MANAGE_KEEP_MS = 30 \* 24 \* 60 \* 60 \* 1000;/m);
  assert.doesNotMatch(challengeGameSource().replace(read('src/challenge-game/storage.js'), ''), /MANAGE_KEEP_MS/);
});
