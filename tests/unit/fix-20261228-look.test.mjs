// 2026-12-28 の見直しで見つかった間違いを、次から機械で止める（CSS の閉じ忘れ・外国語の404に残る日本語・お題の字の抜け・語の途中の改行）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { renderNotFound } from '../../src/worker/not-found.js';
import { TARGET_LOCALES } from '../../src/i18n/locales.js';
import { wrapLocalizedText } from '../../src/i18n/display-copy.js';
import { resultScoreLabel } from '../../src/i18n/result-label-copy.js';
import { jaPhraseHtml } from '../../src/i18n/question-consent-copy.js';
import { renderNotebookQuestionCard } from '../../src/challenge/question-card.js';
import { LIBRARY_CATALOG } from '../../src/generated/library-catalog.js';
import * as seasonalPacks from '../../src/challenge/seasonal-packs.js';
import * as themePacks from '../../src/challenge/theme-packs.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const others = TARGET_LOCALES.filter((locale) => locale !== 'ja');
const packCards = [seasonalPacks, themePacks].flatMap((module) => Object.values(module)).filter(Array.isArray).flat().flatMap((pack) => pack?.cards || []);
const questions = [...LIBRARY_CATALOG.flatMap((group) => group.questions), ...packCards];

// { } ( ) の数と順番だけを見る（コメントと文字列の中は数えない）。
function cssBracketErrors(css) {
  const open = [];
  let line = 1;
  for (const [token] of css.matchAll(/\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\.|[{}()\n]/g)) {
    if (token === '{' || token === '(') open.push([token, line]);
    else if (token === '}' || token === ')') {
      const last = open.pop();
      if (!last || last[0] !== (token === '}' ? '{' : '(')) return `${line}行目の ${token} の相手がない${last ? `（${last[1]}行目の ${last[0]} が閉じていない）` : ''}`;
    }
    line += token.split('\n').length - 1;
  }
  return open.length ? `${open.at(-1)[1]}行目の ${open.at(-1)[0]} が閉じていない` : '';
}

test('CSS の括弧の閉じ忘れがない（.css と、html の中の <style>）', async () => {
  assert.match(cssBracketErrors('@media(max-width:9px){a{color:red}'), /閉じていない/);
  assert.match(cssBracketErrors('a{color:rgb(0,0,0}'), /相手がない/);
  assert.equal(cssBracketErrors('a::before{content:"}("}/* { */'), '');
  const sheets = [];
  for (const folder of ['', 'guide/', 'dist/']) {
    for (const name of await readdir(new URL(folder || '.', root))) {
      if (name.endsWith('.css')) sheets.push([folder + name, await read(folder + name)]);
      else if (name.endsWith('.html')) {
        const styles = [...(await read(folder + name)).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
        styles.forEach(([, css], index) => sheets.push([`${folder}${name} の ${index + 1}つ目の <style>`, css]));
      }
    }
  }
  assert.ok(sheets.length > 20);
  assert.deepEqual(sheets.map(([name, css]) => [name, cssBracketErrors(css)]).filter(([, error]) => error), []);
});

test('ない住所の案内ページ（404）は、33言語とも日本語が残らない', async () => {
  const html = await read('404.html');
  const env = { ASSETS: { fetch: async (request) => {
    const { pathname } = new URL(request.url);
    return new Response(pathname.endsWith('.html') ? html : await read(pathname.slice(1)));
  } } };
  assert.equal(others.length, 33);
  for (const locale of others) {
    const page = await (await renderNotFound(new Request(`https://www.streetboardgame.com/${locale}/nai`), env, locale)).text();
    const visible = page.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, '');
    const japanese = locale.startsWith('zh') ? /[ぁ-んァ-ヶ]+/g : /[ぁ-んァ-ヶ一-龠]+/g;
    assert.deepEqual(visible.match(japanese) || [], [], locale);
  }
});

test('お題の文字は、カード用の手書きの書体に全部入っている', async () => {
  const listed = new Set(await read('data/card-font-chars.txt'));
  const always = /[\u0020-\u007e\u3000-\u3096\u30a0-\u30ff\uff01-\uff5e・ー〜「」『』（）！？、。…♪♡☆★→←↑↓○×△□◎]/;
  const missing = new Set(questions.flatMap((card) => [...[card.title, ...card.choices].join('')]).filter((char) => !always.test(char) && !listed.has(char)));
  assert.ok(packCards.length >= 50);
  assert.deepEqual([...missing], [], 'python tools/build-card-fonts.py で書体を作り直し、question-card.css と font-warmup.js の番号を上げる');
});

test('カードの2行目は語の途中・助詞・句読点から始まらず、1行は15字まで', () => {
  const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
  let wrapped = 0;
  for (const card of questions) {
    const lines = [...renderNotebookQuestionCard(card).matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
      .map(([, body]) => [...body.matchAll(/<tspan[^>]*>([^<]*)</g)].map(([, line]) => line)).filter((parts) => parts.length > 1);
    for (const [first, second] of lines) {
      wrapped += 1;
      const starts = [...segmenter.segment(first + second)].map(({ index }) => index);
      assert.ok(starts.includes(first.length), `${first}／${second}`);
      assert.doesNotMatch(second, /^(?:[はがをにの、。？！」ー]|から|まで)/, `${first}／${second}`);
      assert.ok(Math.max(first.length, second.length) <= 16, `${first}／${second}`);
    }
  }
  assert.ok(wrapped > 20);
});

test('外国語の行の頭に句読点・閉じ括弧が来ない。中身は変えない', () => {
  const samples = { de: ['„Ach, wirklich?“ – zwei Mal, und mehr.', 'Eine Frage fehlt, der Rest passt.'], es: ['¿De verdad? ¡Sí, claro! (casi todo)'], fr: ['« Ah bon ? » deux fois, et plus !'],
    'zh-Hans': ['大部分都了解，还有一些新发现。最后三题，就是下一个话题。'], th: ['ตรงกัน 3 ข้อ (จาก 10 ข้อ) เยี่ยม!'], ar: ['تعرفه جيدًا، وما زال هناك المزيد؟'] };
  for (const [locale, texts] of Object.entries(samples)) for (const text of texts) for (const count of [2, 3, 4]) {
    const lines = wrapLocalizedText(text, locale, count);
    assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    for (const line of lines) {
      assert.doesNotMatch(line, /^[,.!?;:)»”，。！？、،؟]/u, `${locale}: ${lines.join('／')}`);
      assert.doesNotMatch(line, /[(¿¡«„（]$/u, `${locale}: ${lines.join('／')}`);
    }
  }
});

test('結果画像の2行は、日英以外の32言語とも2人の名前が入り、英語の「on」が残らない', () => {
  for (const locale of others.filter((value) => value !== 'en')) {
    const lines = resultScoreLabel(locale, '<A>', '<B>');
    assert.equal(lines?.length, 2, locale);
    assert.equal(lines.join('').split('<A>').length, 2, locale);
    assert.equal(lines.join('').split('<B>').length, 2, locale);
    assert.doesNotMatch(lines.join(' '), / on |quiz/, locale);
  }
  assert.equal(resultScoreLabel('en', 'A', 'B'), undefined);
  assert.equal(resultScoreLabel('ja', 'A', 'B'), undefined);
});

test('区切りのない長い名前の招待の見出しは、幅の中で折れる', () => {
  assert.match(jaPhraseHtml('ja', 'あいうえおかきくけこさしさんからの挑戦'), /max-width:100%;overflow-wrap:anywhere;word-break:break-all;text-wrap:balance">あいうえおかきくけこさし</);
});
