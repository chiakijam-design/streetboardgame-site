// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、規約などのページと改定前の規約の段。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { LEGAL_STYLE_PATH } from '../generated/build-styles.js';
import { injectInfoCopy } from '../content/search-copy.js';

const LEGAL_PAGE_FILES = Object.freeze({
  '/terms': '/terms.html',
  '/privacy': '/privacy.html',
  '/legal': '/legal.html',
  '/content-guidelines': '/content-guidelines.html',
  '/minor-policy': '/minor-policy.html',
});


// 改定前の規約（noindex・no-store・案内の差し込み）
export async function legalHistoryResponse(request, env, url, path) {
  if (path.startsWith('/legal-history/')) {
    const response = await env.ASSETS.fetch(new Request(url, { method: 'GET' }));
    const headers = new Headers(response.headers);
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    headers.set('cache-control', 'no-store');
    let body = response.body;
    if (response.ok && /text\/html/i.test(headers.get('content-type') || '')) {
      const notice = '<aside style="max-width:68rem;margin:1rem auto;padding:1rem;background:#fff5d0;border:2px solid #333;line-height:1.8;font-family:sans-serif"><strong>改定前の版</strong><p>これは改定前の版です。現在の内容は各ページをご覧ください。</p><a href="/challenge">無料クイズ</a> / <a href="/contact">お問い合わせフォーム</a></aside>';
      // 2026-11-17: /creator-terms and /refund-policy are gone (410). Links to
      // them inside an archived version point to the archived copy of the same
      // period instead (the archive files themselves stay byte-identical).
      const era = /^\/legal-history\/2026-10-23-/.test(path) ? '2026-10-23-' : '';
      body = (await response.text())
        .replace(/(href="|"url":")((?:https:\/\/www\.streetboardgame\.com)?)\/(creator-terms|refund-policy)"/g, (match, attr, origin, page) => `${attr}${origin}/legal-history/${era}${page}.html"`)
        .replace(/<body\b[^>]*>/i, '$&' + notice)
        // 2026-12-05（F1 Codex 16・Gemini 3）：原本が読む古い CSS は組み立てで消えているので、今の法務の CSS に差し替える
        .replace(/(<link\b[^>]*\bdata-build-style="legal"[^>]*\bhref=")[^"]*(")/i, (match, head, tail) => `${head}${LEGAL_STYLE_PATH}${tail}`)
        // 2026-11-27（Codex 見直し 11/26 ①-10）：ページの中の robots の印も HTTP の印とそろえる（保存している原本は変えない）
        .replace(/(<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=)["'][^"']*["']/i, '$1"noindex, nofollow, noarchive"');
    }
    return new Response(request.method === 'HEAD' ? null : body, { status: response.status, headers });
  }
}

// 規約などのページ（「.html」と「/」つきは正しい住所へ）
export async function legalPageResponse(request, env, url, rawPath, path) {
  const cleanLegalPath = Object.entries(LEGAL_PAGE_FILES)
    .find(([, file]) => rawPath === file)?.[0];
  // 2026-12-04（Astra 見直し08）：転送先にクエリ（?analytics=exclude など）を引き継ぐ
  if (cleanLegalPath) {
    return Response.redirect(url.origin + cleanLegalPath + url.search, 301);
  }

  if (rawPath !== '/' && rawPath.endsWith('/') && LEGAL_PAGE_FILES[path]) {
    return Response.redirect(url.origin + path + url.search, 301);
  }

  if (LEGAL_PAGE_FILES[path]) {
    const legalUrl = new URL(LEGAL_PAGE_FILES[path], url.origin);
    const response = await env.ASSETS.fetch(new Request(legalUrl.toString(), {
      method: 'GET',
      headers: request.headers,
    }));
    const headers = new Headers(response.headers);
    headers.set('content-type', 'text/html; charset=UTF-8');
    // 2026-12-18（本人 OK）：運営者情報には、書き下ろしの説明（サービスの内容・連絡の方法・保存期間・編集方針）を足す
    return new Response(request.method === 'HEAD' ? null : (response.status === 200 ? injectInfoCopy(await response.text(), 'ja', path) : await response.text()), {
      status: response.status,
      headers,
    });
  }
}
