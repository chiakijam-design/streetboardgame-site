// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、クイズの画面（/challenge・管理・ボード・10問パックの一覧）の段。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { injectLibraryCatalog } from '../challenge/library-catalog.js';
import { hiddenQuestionIds, stripHiddenQuestions } from '../questions/hidden-public.js';
import { personalizeRoomPage } from '../challenge/share-meta.js';
import { applySearchMeta, injectChallengeCopy, setLibraryHeading } from '../content/search-copy.js';
import { applyChallengeLibraryMeta, selectQuestionDataScript, applyChallengeShareMeta } from './page-meta.js';

const CHALLENGE_PAGE_PATHS = new Set([
  '/challenge',
  '/challenge/manage',
  '/challenge/ranking',
  '/challenge/library',
]);

// クイズの画面（共有の住所なら出題者の名前を入れる）
export async function challengePageResponse(request, env, url, rawPath, path) {
  if (rawPath !== '/' && rawPath.endsWith('/') && CHALLENGE_PAGE_PATHS.has(path)) {
    return Response.redirect(url.origin + path + url.search, 301);
  }

  if (CHALLENGE_PAGE_PATHS.has(path)) {
    const challengeUrl = new URL('/challenge.html', url.origin);
    // 2026-12-05（F1 Codex 06）：書き換える HTML の元は、いつも中身ごと受け取る（条件付きの見出しを渡さない）。
    // 元が 200 で返らないとき（一時的な障害など）は、そのまま空の本文で 304 などを作らず、再読み込みできる 503 にする。
    const templateHeaders = new Headers(request.headers);
    templateHeaders.delete('if-none-match');
    templateHeaders.delete('if-modified-since');
    const response = await env.ASSETS.fetch(new Request(challengeUrl.toString(), {
      method: 'GET',
      headers: templateHeaders,
    }));
    if (response.status !== 200) return templateUnavailable(request);
    const headers = new Headers(response.headers);
    headers.delete('etag');
    headers.delete('last-modified');
    headers.set('content-type', 'text/html; charset=UTF-8');
    if (url.searchParams.has('room') || path === '/challenge/manage' || path === '/challenge/ranking') {
      headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    }
    const html = request.method === 'HEAD' ? null : await response.text();
    const localizedBody = html && path === '/challenge/library'
      ? setLibraryHeading(injectLibraryCatalog(applySearchMeta(applyChallengeLibraryMeta(html), 'ja', '/challenge/library')), 'ja')
      : html && path === '/challenge'
        ? injectChallengeCopy(applyChallengeShareMeta(html, url), 'ja')
        : html;
    let body = localizedBody ? selectQuestionDataScript(stripHiddenQuestions(localizedBody, await hiddenQuestionIds(env)), 'ja') : localizedBody;
    // 2026-11-22（Gemini 見直し27）：管理・ボードの画面は、ページの中の印も noindex に（HTTP の印と同じ）
    if (body && (path === '/challenge/manage' || path === '/challenge/ranking')) body = body.replace(/(<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=)["'][^"']*["']/i, '$1"noindex, nofollow, noarchive"');
    if (body && path === '/challenge' && url.searchParams.has('room')) {
      const shared = await personalizeRoomPage(body, env, url, 'ja');
      body = shared.html;
      if (shared.personalized) headers.set('cache-control', 'no-store');
    }
    return new Response(body, {
      status: response.status,
      headers,
    });
  }
}

// 2026-12-05（F1 Codex 06・13）：元の HTML を受け取れなかったときの応答（検索ロボットにも一時的な障害と分かるように）
export function templateUnavailable(request) {
  return new Response(request.method === 'HEAD' ? null : 'Service Unavailable', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=UTF-8', 'cache-control': 'no-store', 'retry-after': '60', 'x-robots-tag': 'noindex' },
  });
}
