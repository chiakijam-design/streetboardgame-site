// 2026-12-07（Fable 5.2 の見直し 中3）：運営の画面は下線の住所でも Worker を通し、Access で守られた /question-ops へ転送する
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { htmlAliasRedirect } from '../../src/worker/redirects.js';

test('/question_ops（下線）は Worker を通り、/question-ops へ 301', () => {
  const conf = readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8');
  for (const p of ['"/question_ops"', '"/question_ops/"', '"/question_ops.html"']) assert.ok(conf.includes(p), p);
  for (const p of ['/question_ops', '/question_ops/', '/question_ops.html']) {
    const r = htmlAliasRedirect(new URL('https://example.com' + p), p);
    assert.equal(r?.status, 301, p);
    assert.equal(new URL(r.headers.get('location')).pathname, '/question-ops', p);
  }
});
