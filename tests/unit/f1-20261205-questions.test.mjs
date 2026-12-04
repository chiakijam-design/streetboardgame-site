// 2026-12-05（F1 の見直し）：お題の番号・言語・非公開・運営の画面の直しを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyManagedQuestionCards } from '../../src/questions/catalog.js';
import {
  submissionSourceMode, isSubmissionSourceMode, sourceModeLanguage, catalogIdPrefix, catalogIdLanguage, catalogLanguagesFor,
} from '../../src/questions/question-language.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('Codex 10: 投稿した画面の言語のまま送り、採用した番号と配る相手もその言語にする', () => {
  assert.equal(submissionSourceMode('ja'), 'challenge');
  assert.equal(submissionSourceMode('en'), 'challenge-en');
  assert.equal(submissionSourceMode('es'), 'challenge-es');
  assert.equal(submissionSourceMode('zh-Hans'), 'challenge-zh-Hans');
  for (const mode of ['challenge', 'challenge-en', 'challenge-es', 'challenge-zh-Hant', 'live-challenge', 'live-challenge-en']) assert.ok(isSubmissionSourceMode(mode), mode);
  for (const mode of ['challenge-xx', 'challenge-ja', 'other', '']) assert.equal(isSubmissionSourceMode(mode), false, mode);
  assert.equal(sourceModeLanguage('challenge-es'), 'es');
  assert.equal(sourceModeLanguage('challenge-en'), 'en');
  assert.equal(sourceModeLanguage('challenge'), 'ja');
  assert.equal(catalogIdPrefix('es'), 'CUSX_es_');
  assert.equal(catalogIdLanguage('CUSX_es_0123456789ABCDEF0123'), 'es');
  assert.equal(catalogIdLanguage('CUSEN0123456789ABCDEF0123'), 'en');
  assert.equal(catalogIdLanguage('CUSE0123456789ABCDEF012'), 'ja');
  assert.deepEqual(catalogLanguagesFor('es'), ['en', 'es']);
  const managed = [
    { id: 'CUSX_es_A', title: '¿Qué prefieres?', choices: ['a', 'b', 'c', 'd', 'e'], sourceKind: 'custom', language: 'es', status: 'approved' },
    { id: 'CUSENA', title: 'Which?', choices: ['a', 'b', 'c', 'd', 'e'], sourceKind: 'custom', language: 'en', status: 'approved' },
  ];
  assert.deepEqual(applyManagedQuestionCards([], managed, 'challenge', catalogLanguagesFor('en')).map((card) => card.id), ['CUSENA']);
  assert.deepEqual(applyManagedQuestionCards([], managed, 'challenge', catalogLanguagesFor('es')).map((card) => card.id), ['CUSX_es_A', 'CUSENA']);
  assert.deepEqual(applyManagedQuestionCards([], managed, 'challenge', catalogLanguagesFor('fr')).map((card) => card.id), ['CUSENA']);
  assert.match(read('src/challenge-game/actions/creator.js'), /sourceMode: submissionSourceMode\(currentLocale\)/);
});

test('Codex 08: 部屋に保存するお題の番号は80文字まで切らない。前に24文字で切れた英語の番号は元の番号で数える', () => {
  const src = read('src/challenge/api.js');
  assert.match(src, /id: String\(card && card\.id \|\| ''\)\.slice\(0, 80\)/);
  assert.doesNotMatch(src, /card\.id \|\| ''\)\.slice\(0, 24\)/);
  assert.match(src, /length === 24 && \/\^CUSEN\/\.test/);
});

test('Gemini 6・9: 運営の画面は分類を書き換えず、「通常版」の言い方を使わない', () => {
  const ops = read('question_ops.js');
  assert.equal((ops.match(/category: current\.category \|\| 'みんなのお題'/g) || []).length, 2);
  assert.match(ops, /category: item\.category \|\| 'みんなのお題'/);
  assert.doesNotMatch(ops.slice(ops.indexOf('function readQuestionRow'), ops.indexOf('function markDirty')), /category/);
  assert.doesNotMatch(ops, /通常版/);
  assert.doesNotMatch(read('question_ops.html'), /通常版/);
});
