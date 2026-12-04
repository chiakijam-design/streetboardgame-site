// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、運営の画面（/question-ops）の段。中身は変えていない。

// 運営の画面（noindex・no-store・no-referrer）
export async function opsPageResponse(request, env, url, rawPath, path) {
  if (rawPath !== '/' && rawPath.endsWith('/') && path === '/question-ops') {
    return Response.redirect(url.origin + path, 301);
  }

  if (path === '/question-ops') {
    const opsUrl = new URL('/question_ops.html', url.origin);
    const response = await env.ASSETS.fetch(new Request(opsUrl.toString(), {
      method: 'GET',
      headers: request.headers,
    }));
    const headers = new Headers(response.headers);
    headers.set('content-type', 'text/html; charset=UTF-8');
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    headers.set('cache-control', 'no-store');
    headers.set('referrer-policy', 'no-referrer');
    return new Response(request.method === 'HEAD' ? null : await response.text(), { status: response.status, headers });
  }
}
