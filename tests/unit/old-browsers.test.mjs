// 2026-12-31：古い iPhone（iOS 15.3 以前）・古い Android で、結果・お題のカード・編集・自作が止まっていた。
// 組み立て（esbuild の es2018）は書き方だけを直し、新しい命令は補わないので、配るファイルに残っていないかを機械で見る。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { copyPlainData, randomId } from '../../src/core/old-browsers.js';
import { getChallengeReviewLines, getChallengeReviewLinesEnglish } from '../../src/challenge/result.js';
import { wrapLocalizedText } from '../../src/i18n/display-copy.js';
import { renderNotebookQuestionCard } from '../../src/challenge/question-card.js';
import { changePersonalQuestions } from '../../src/questions/personal-library.js';
import { personalBatchCopy } from '../../src/i18n/personal-question-batch-copy.js';
import { challengeCompletionCopy } from '../../src/i18n/challenge-completion-copy.js';

const root = new URL('../../', import.meta.url);

// 名前と、iPhone で使えるようになった版。ここにある命令は、画面のコードで直に呼ばない（代わりは src/core/old-browsers.js か、昔からある書き方）。
const NEW_COMMANDS = [
  ['.at()', '15.4', /\.at\(/], ['structuredClone', '15.4', /structuredClone/], ['randomUUID', '15.4', /randomUUID/],
  ['replaceAll', '13.4', /\.replaceAll\b/], ['replaceChildren', '14', /replaceChildren/],
  ['Object.hasOwn', '15.4', /Object\.hasOwn\b/], ['Object.groupBy', '17.4', /(?:Object|Map)\.groupBy\b/], ['Array.fromAsync', '16.4', /Array\.fromAsync/],
  ['findLast', '15.4', /\.findLast(?:Index)?\b/], ['toSorted など', '16', /\.(?:toSorted|toReversed|toSpliced)\b/],
  ['Promise.any・withResolvers', '14', /Promise\.(?:any|withResolvers|try)\b/], ['Promise.allSettled', '13', /Promise\.allSettled\b/],
  ['AbortSignal.timeout・any', '16', /AbortSignal\.(?:timeout|any)\b/], ['WeakRef', '14.5', /\b(?:WeakRef|FinalizationRegistry)\b/],
  ['isWellFormed', '16.4', /\.(?:isWellFormed|toWellFormed)\b/], ['URL.canParse', '17', /URL\.(?:canParse|parse)\b/],
  ['ResizeObserver', '13.4', /\bResizeObserver\b/], ['requestSubmit', '16', /\.requestSubmit\b/], ['checkVisibility', '17.4', /\.checkVisibility\b/],
  ['roundRect', '16', /\.roundRect\b/], ['createImageBitmap・OffscreenCanvas', '15', /\b(?:createImageBitmap|OffscreenCanvas)\b/],
  ['後ろを見る正規表現 (?<!…)', '16.4', /\(\?<[=!]/], ['BigInt', '14', /\bBigInt\b/],
];

async function servedScripts() {
  const files = ['analytics.js', 'global-pv.js', 'pack-send.js'];
  for (const folder of ['dist/', 'assets/vendor/']) {
    for (const name of await readdir(new URL(folder, root))) if (name.endsWith('.js')) files.push(folder + name);
  }
  const scripts = await Promise.all(files.map(async (file) => [file, await readFile(new URL(file, root), 'utf8')]));
  for (const file of ['index.html', 'challenge.html', 'question_ops.html', 'guide/daily-quiz.html']) {
    const page = await readFile(new URL(file, root), 'utf8');
    for (const [, code] of page.matchAll(/<script(?![^>]*(?:\ssrc=|ld\+json))[^>]*>([\s\S]*?)<\/script>/g)) scripts.push([`${file} の中`, code]);
  }
  return scripts;
}

test('配る JavaScript に、古い端末にない命令が残っていない', async () => {
  const scripts = await servedScripts();
  assert.ok(scripts.length >= 14, `${scripts.length}`);
  const left = scripts.flatMap(([file, code]) => NEW_COMMANDS.filter(([, , pattern]) => pattern.test(code)).map(([name, version]) => `${file}：${name}（iOS ${version} から）`));
  assert.deepEqual(left, []);
});

test('組み立てない小さな JavaScript に、新しい書き方（?. と ??）がない', async () => {
  for (const file of ['analytics.js', 'global-pv.js', 'pack-send.js']) {
    assert.doesNotMatch(await readFile(new URL(file, root), 'utf8'), /\?\.[A-Za-z_$([]|\?\?/, file);
  }
});

// 命令そのものを一時的に消して、古い端末をまねる
function withoutNewCommands(run) {
  const targets = [[Array.prototype, 'at'], [String.prototype, 'at'], [String.prototype, 'replaceAll'], [Array.prototype, 'findLast'], [globalThis, 'structuredClone'], [Intl, 'Segmenter'], [Object.getPrototypeOf(globalThis.crypto), 'randomUUID']];
  const saved = targets.map(([owner, name]) => [owner, name, Object.getOwnPropertyDescriptor(owner, name)]);
  try {
    for (const [owner, name] of targets) delete owner[name];
    assert.equal([].at, undefined);
    return run();
  } finally {
    for (const [owner, name, descriptor] of saved) if (descriptor) Object.defineProperty(owner, name, descriptor);
  }
}

test('新しい命令のない端末でも、10問の結果の文・お題のカード・自作の保存が動く', () => {
  const answers = Array.from({ length: 10 }, (_, index) => ({ match: index !== 4, card: { category: `分野${index}`, title: `お題${index}` } }));
  const result = { score: 9, total: 10, creatorName: 'さくら', participant: { name: 'ゆう' }, answers };
  const card = { id: 'EN1', title: 'If I had one completely free day, what would I most like to do with it?', choices: ['Sleep in, then do nothing at all until noon', 'Go out', 'Read', 'Cook', 'Call a friend'] };
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  withoutNewCommands(() => {
    assert.match(getChallengeReviewLines(result)[2], /お題4/);
    assert.ok(getChallengeReviewLinesEnglish(result).length);
    assert.equal(wrapLocalizedText(card.title, 'en', 2).length, 2);
    assert.match(renderNotebookQuestionCard(card, { locale: 'en' }), /<svg/);
    const saved = changePersonalQuestions(storage, { type: 'save', question: { title: '自作', choices: ['1', '2', '3', '4', '5'] } });
    assert.equal(saved.ok, true);
    assert.match(personalBatchCopy('ja', 'apply', { count: 2 }), /2/);
    assert.ok(challengeCompletionCopy('en', 3, 10));
  });
});

test('写しと番号の代わりは、本物と同じ働きをする', () => {
  const card = { id: 'A', title: 'お題', choices: ['1', '2'], history: [{ title: '前' }] };
  const copy = copyPlainData(card);
  assert.deepEqual(copy, card);
  copy.choices[0] = '直した'; copy.history[0].title = '直した';
  assert.deepEqual([card.choices[0], card.history[0].title], ['1', '前']);
  assert.equal(copyPlainData(undefined), undefined);
  const ids = new Set(Array.from({ length: 200 }, () => randomId()));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
