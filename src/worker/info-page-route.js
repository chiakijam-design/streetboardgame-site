// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、説明ページ（遊び方・About・製品版）の段。中身は変えていない。
import { infoPageMarkup, infoPageFontStyles } from '../generated/info-pages.js';
import { INFO_PAGES } from './info-pages.js';
import { applySeoMeta } from './page-meta.js';
import { templateUnavailable } from './challenge-pages.js';
import { applySearchMeta, injectInfoCopy } from '../content/search-copy.js';

// 説明ページ（トップの組み立てに中身と SEO の印を入れる）
export async function infoPageResponse(request, env, url, rawPath, path) {
  const pageMap = INFO_PAGES;

  // 2026-12-04（Astra 見直し08）：転送先にクエリ（?to=contact・?analytics=exclude など）を引き継ぐ
  if (rawPath !== '/' && rawPath.endsWith('/') && pageMap[path]) {
    return Response.redirect(url.origin + path + url.search, 301);
  }

  if (pageMap[path]) {
    const indexUrl = new URL('/index.html', url.origin);
    const indexRequest = new Request(indexUrl.toString(), {
      method: 'GET',
      headers: request.headers,
    });
    const response = await env.ASSETS.fetch(indexRequest);
    // 2026-12-05（F1 Codex 13）：元のトップの HTML を受け取れなかったときは、エラーの本文を 200 の説明ページとして返さない
    if (response.status !== 200 || !/text\/html/i.test(response.headers.get('content-type') || '')) return templateUnavailable(request);
    const html = await response.text();
    const headers = new Headers(response.headers);
    headers.set('content-type', 'text/html; charset=UTF-8');
    let rendered = html.replace(
      /<div id="root"[^>]*>[\s\S]*?<\/div><!-- \/home-prerender -->/,
      () => `<div id="root" aria-live="polite">${infoPageMarkup[path]}</div><!-- /home-prerender -->`,
    );
    if (infoPageFontStyles[path]) {
      rendered = rendered
        .replace(/<link id="brand-font-styles" data-href="[^"]+"/, `<link id="brand-font-styles" data-page-subset="true" data-href="${infoPageFontStyles[path]}"`)
        .replace(/(<noscript id="brand-font-fallback"><link href=")[^"]+/, `$1${infoPageFontStyles[path]}`);
    }
    // 2026-12-05（本人 OK）：HEAD には本文を付けない（ほかの段と同じ）
    // 2026-12-18（本人 OK）：About・製品版には、書き下ろしの説明を画面の下に足す（src/content/info-copy.js）
    return new Response(request.method === 'HEAD' ? null : injectInfoCopy(applySearchMeta(applySeoMeta(rendered, pageMap[path]), 'ja', path), 'ja', path), {
      status: 200,
      headers,
    });
  }
}
