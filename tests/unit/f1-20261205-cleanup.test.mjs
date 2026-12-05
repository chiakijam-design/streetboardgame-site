// 2026-12-05（F1 の見直し）：使わなくなったコード・届かない分岐・古い文書の片付けを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('Codex 17・Gemini 7: 呼び出し元のない関数・届かない分岐・残り物を消した', () => {
  for (const name of ['readQuestionReportRateLimit', 'addQuestionReportRateLimit']) assert.ok(!read('src/db/question-report-rate-limits.js').includes(`function ${name}(`), name);
  for (const name of ['readQuestionSubmissionLimit', 'addQuestionSubmissionLimit']) assert.ok(!read('src/db/question-submission-limits.js').includes(`function ${name}(`), name);
  assert.doesNotMatch(read('src/admin/auth.js'), /function listAdminSessions|function revokeAdminSessionById/);
  const redirects = read('src/worker/redirects.js');
  assert.doesNotMatch(redirects, /'\/live'|'\/live-guide'|'\/live_challenge\.html'/);
  assert.doesNotMatch(read('src/worker/legal-pages.js'), /'\/refund-policy': /);
  assert.doesNotMatch(read('tools/test-server.mjs'), /MemoryR2|PassthroughImages|LIVE_MEDIA|IMAGES:/);
  assert.doesNotMatch(read('.assetsignore'), /live_challenge|live_ops|en\/index\.html/);
  assert.equal((read('challenge_game.js').match(/import '\.\/src\/challenge\/packs\.js';/g) || []).length, 1);
  assert.doesNotMatch(read('src/platform/inviteShare.js'), /challengeCopy/);
});

test('Gemini 10: 文書の古い記述（wwwなしの住所・R2・GTM・10問固定・LIVE の仕掛け・更新日）を今のコードに合わせた', () => {
  assert.match(read('DEPLOY_CLOUDFLARE.md'), /Domain: `www\.streetboardgame\.com`/);
  assert.doesNotMatch(read('DEPLOY_CLOUDFLARE.md'), /Verify `https:\/\/streetboardgame\.com`/);
  assert.doesNotMatch(read('RESTORE_GUIDE.md'), /D1・R2・Secrets/);
  assert.match(read('docs/player-measurement.md'), /GTM を動かさず/);
  assert.doesNotMatch(read('docs/play-daily-counts.md'), /10問と正解の保存成功|10問回答の完了/);
  assert.doesNotMatch(read('docs/play-daily-actions.md'), /同じ10問|をDROPする/);
  assert.match(read('docs/PRIVACY_OPERATIONS.md'), /^最終更新: 2026-12-05/m);
});
