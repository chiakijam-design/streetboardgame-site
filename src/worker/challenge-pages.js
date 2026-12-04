// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、クイズの画面（/challenge・管理・ボード・10問パックの一覧）の段。
// 中身は変えていない。自分の住所なら応答を返し、違えば何も返さない。
import { injectLibraryCatalog } from '../challenge/library-catalog.js';
import { hiddenQuestionIds, stripHiddenQuestions } from '../questions/hidden-public.js';
import { personalizeRoomPage } from '../challenge/share-meta.js';
import { injectChallengeCopy, setLibraryHeading } from '../content/search-copy.js';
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
    const response = await env.ASSETS.fetch(new Request(challengeUrl.toString(), {
      method: 'GET',
      headers: request.headers,
    }));
    const headers = new Headers(response.headers);
    headers.set('content-type', 'text/html; charset=UTF-8');
    if (url.searchParams.has('room') || path === '/challenge/manage' || path === '/challenge/ranking') {
      headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    }
    const html = request.method === 'HEAD' ? null : await response.text();
    const localizedBody = html && path === '/challenge/library'
      ? setLibraryHeading(injectLibraryCatalog(applyChallengeLibraryMeta(html)), 'ja')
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
