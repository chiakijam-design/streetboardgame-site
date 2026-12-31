// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、API の入口と workers.dev での運営の画面の遮断。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { handleAdminApi } from '../admin/api.js';
import { handleChallengeApi } from '../challenge/api.js';
import { handleQuestionApi } from '../questions/api.js';
import { handleContactApi } from '../contact/api.js';

// workers.dev の住所では運営の画面と運営の API を見せない
export function workersDevAdminResponse(request, url, path) {
  // Cloudflare Access only protects the custom domain. Do not expose the
  // management surface through the Worker preview hostname, which would
  // otherwise bypass the Access policy applied to www.streetboardgame.com.
  const isWorkersDevHost = url.hostname.endsWith('.workers.dev');
  const isAdminSurface = /^\/question-ops(?:\/|$)/.test(path)
    || /^\/api\/(?:admin|questions\/admin)(?:\/|$)/.test(path);
  // 2026-12-31：運営の住所の区切りを「%2F」などで書くと、前に置いた Cloudflare Access の決まりに当たらないおそれがある。
  // 運営の画面と API の正しい住所に「%」は入らないので、入っていれば断る。
  if (isAdminSurface && (isWorkersDevHost || url.pathname.includes('%'))) {
    return new Response(request.method === 'HEAD' ? null : 'Not Found', {
      status: 404,
      headers: {
        'content-type': 'text/plain; charset=UTF-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    });
  }
}

// 2026-12-05（本人「ちっちゃいこと4つとも直す」）：クイズとお題の API の JSON にも、検索に出さない印を付ける
// （運営のログイン・お問い合わせ・/api/remote と同じ値。中で印を付けた応答はそのまま）。
const API_ROBOTS_TAG = 'noindex, nofollow, noarchive';
async function withApiRobotsTag(pending) {
  const response = await pending;
  if (!response || response.headers.has('x-robots-tag')) return response;
  const tagged = new Response(response.body, response);
  tagged.headers.set('x-robots-tag', API_ROBOTS_TAG);
  return tagged;
}

// API の入口（運営のログイン・CSP の報告・クイズ・お問い合わせ・お題）
export function apiResponse(request, env, path) {
  // Operator sign-in lives under /api/questions/admin/ so the Cloudflare Access
  // policy that guards /question-ops and its APIs also guards it (2026-11-15).
  if (path === '/api/questions/admin/session' || path.startsWith('/api/questions/admin/session/') || path === '/api/security/csp-report') {
    return handleAdminApi(request, env, path);
  }

  if (path.startsWith('/api/remote')) {
    return new Response(JSON.stringify({ error: 'not-found' }), {
      status: 404,
      headers: {
        'content-type': 'application/json; charset=UTF-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      },
    });
  }

  if (path.startsWith('/api/challenge')) {
    return withApiRobotsTag(handleChallengeApi(request, env, path));
  }

  if (path === '/api/contact') {
    return handleContactApi(request, env);
  }

  if (path.startsWith('/api/questions')) {
    return withApiRobotsTag(handleQuestionApi(request, env, path));
  }
}
