// 2026-12-04（Astra 見直し28・29）：初対面の記事を読み終えた人が、そのテーマのパックですぐ作れること／共有したときに話題が画像で分かること。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../../guide/first-meeting-questions.html', import.meta.url), 'utf8');

test('28：記事の最後の「初対面向けの自分クイズを作る」は、初対面のパックを選んだ作成の画面へ進む', () => {
  assert.match(html, /<a href="\/challenge\?pack=easy-first-meeting">初対面向けの自分クイズを作る ▶<\/a>/);
});

test('29：記事の共有画像は、初対面のパックの画像（個人名・点数は入らない）', () => {
  const image = 'https://www.streetboardgame.com/assets/pack-share/ja-easy-first-meeting.jpg?v=20261127';
  assert.ok(html.includes(`<meta property="og:image" content="${image}" />`));
  assert.ok(html.includes(`"image":"${image}"`));
  assert.ok(existsSync(new URL('../../assets/pack-share/ja-easy-first-meeting.jpg', import.meta.url)));
});
