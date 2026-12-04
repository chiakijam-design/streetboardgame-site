// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、運営の画面（/question-ops）の段。中身は変えていない。

import { templateUnavailable } from './challenge-pages.js';

// 運営の画面（noindex・no-store・no-referrer）
export async function opsPageResponse(request, env, url, rawPath, path) {
  if (rawPath !== '/' && rawPath.endsWith('/') && path === '/question-ops') {
    return Response.redirect(url.origin + path, 301);
  }

  if (path === '/question-ops') {
    const opsUrl = new URL('/question_ops.html', url.origin);
    // 2026-12-05（F1 Codex 06）：条件付きの再読み込みでも 304 で空の本文にならないよう、元は中身ごと受け取る
    const templateHeaders = new Headers(request.headers);
    templateHeaders.delete('if-none-match');
    templateHeaders.delete('if-modified-since');
    const response = await env.ASSETS.fetch(new Request(opsUrl.toString(), {
      method: 'GET',
      headers: templateHeaders,
    }));
    if (response.status !== 200) return templateUnavailable(request);
    const headers = new Headers(response.headers);
    headers.set('content-type', 'text/html; charset=UTF-8');
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    headers.set('cache-control', 'no-store');
    headers.set('referrer-policy', 'no-referrer');
    headers.delete('etag');
    headers.delete('last-modified');
    return new Response(request.method === 'HEAD' ? null : await response.text(), { status: response.status, headers });
  }
}
