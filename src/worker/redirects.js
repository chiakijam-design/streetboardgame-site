// 2026-12-04（作り直し W1）：_worker.js の handleRequest から移した、転送・410・昔の住所の段。中身は変えていない。
// どの関数も、自分の住所なら応答を返し、違えば何も返さない（handleRequest は同じ順番で次の段へ進む）。
import { isRetiredLivePage, liveRetiredResponse, isRemovedPricingPage, isRemovedRefundPage, removedPricingResponse } from '../retired/live.js';
import { PUBLIC_LOCALES } from '../generated/public-locales.js';
import { renderNotFound } from './not-found.js';

const RETIRED_GAME_PATHS = new Set([
  '/love',
  '/friends',
  '/family',
  '/boardgame',
  '/remote',
  '/remote-boardgame',
]);
// 2026-12-05（F1 Gemini 7）：/live・/live-guide・/live_challenge.html は、手前の retiredPageResponse が 410 を返すので、ここからは外した。

// 終わったページ（410）と、直接は見せない組み立ての中間ファイル
export function retiredPageResponse(request, url, path) {
  if (isRemovedPricingPage(path) || isRemovedRefundPage(path)) return removedPricingResponse(request);
  if (isRetiredLivePage(path, url.searchParams)) return liveRetiredResponse(request);
  if (path.startsWith('/api/live')) return liveRetiredResponse(request, true);
  // These build artifacts are fetched internally; stable locale URLs are
  // the public entry points, including historical invitation query strings.
  if (path.startsWith('/locale-pages/')) return new Response('Not Found', { status: 404 });
}

// 2026-12-22（見直し ③24）：結果画像の QR に入れる短い住所。/q/部屋の番号（言語つきは /en/q/部屋の番号）から参加のページへ。
// 印（utm_*）は前の QR と同じものをここで付ける。一時的な転送（302）にして、覚えさせない。
export function resultQrRedirect(request, url, path) {
  const match = /^(?:\/([a-z]{2}(?:-[A-Za-z]{2,4})?))?\/q\/([A-Za-z0-9]{8})$/.exec(path);
  if (!match || (match[1] && !PUBLIC_LOCALES.includes(match[1])) || !/^(?:GET|HEAD)$/.test(request.method)) return undefined;
  const prefix = match[1] && match[1] !== 'ja' ? `/${match[1]}` : '';
  const target = new URL(`${prefix}/challenge?room=${match[2].toUpperCase()}&utm_source=share&utm_medium=qr&utm_campaign=result_image`, url.origin);
  return new Response(null, { status: 302, headers: {
    location: keepAnalyticsExclusion(target, url).toString(), 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive',
  } });
}

// 「.html」で終わる住所と、言語のトップの「/」なしを正しい住所へ
export function htmlAliasRedirect(url, rawPath) {
  const cleanHtmlPaths = {
    '/index.html': '/',
    '/en/index.html': '/en/',
    '/en/terms.html': '/en/terms',
    '/en/privacy.html': '/en/privacy',
    '/challenge.html': '/challenge',
    '/question_ops.html': '/question-ops',
    '/question_ops': '/question-ops',
    '/question_ops/': '/question-ops',
  };
  // /en (no slash) used to render the full runtime catalog inline (~640KB).
  // The English top page lives at /en/ like every other locale (2026-11-15).
  if (rawPath === '/en') {
    return Response.redirect(url.origin + '/en/' + url.search, 301);
  }
  // 2026-11-22（Gemini 見直し9）：ほかの言語のトップも /es → /es/ にそろえる
  const bareLocale = /^\/([a-z]{2}(?:-[A-Za-z]{2,4})?)$/.exec(rawPath);
  if (bareLocale && bareLocale[1] !== 'ja' && PUBLIC_LOCALES.includes(bareLocale[1])) {
    return Response.redirect(url.origin + rawPath + '/' + url.search, 301);
  }
  // 2026-12-22（見直し ③19）：読みものの住所の「/」なし・index.html は、307（一時的）でなく 301 で正しい住所へ
  if (rawPath === '/guide' || rawPath === '/guide/index' || rawPath === '/guide/index.html') {
    return Response.redirect(url.origin + '/guide/' + url.search, 301);
  }
  const guideHtml = /^(\/guide\/[a-z0-9-]+)(?:\.html|\/)$/.exec(rawPath);
  if (guideHtml) return Response.redirect(url.origin + guideHtml[1] + url.search, 301);
  // 2026-12-22（見直し ③18）：言語の印の大文字・小文字がちがう住所（/EN/・/zh-hans/challenge）を正しい住所へ
  const first = /^\/([A-Za-z]{2}(?:-[A-Za-z]{2,4})?)(\/.*)?$/.exec(rawPath);
  if (first && !PUBLIC_LOCALES.includes(first[1])) {
    const locale = PUBLIC_LOCALES.find((item) => item.toLowerCase() === first[1].toLowerCase());
    if (locale) return Response.redirect(url.origin + (locale === 'ja' ? '' : '/' + locale) + (first[2] || '/') + url.search, 301);
  }
  if (cleanHtmlPaths[rawPath]) {
    return Response.redirect(url.origin + cleanHtmlPaths[rawPath] + url.search, 301);
  }
}

// 昔のゲームの住所は 404 の案内ページ
export function retiredGameResponse(request, env, path) {
  if (RETIRED_GAME_PATHS.has(path)) {
    return renderNotFound(request, env);
  }
}

// 昔の Wix の住所を正しい住所へ
export function legacyRedirect(url, path) {
  // 旧Wix URL → 正規URLへ恒久リダイレクト
  const redirectMap = {
    '/watachan': '/',
    '/contact': '/about?to=contact',
  };

  if (redirectMap[path]) {
    const target = new URL(redirectMap[path], url.origin);
    return Response.redirect(keepAnalyticsExclusion(target, url).toString(), 301);
  }
}

// 2026-12-05（F1 Codex 07）：転送しても「アクセス解析を停止」の指定（?analytics=exclude）だけは引き継ぐ。
// 最初の応答は転送だけで停止を保存する処理が動かないので、落とすと新しい端末では転送先で数えられてしまう。
// 転送先に要る値（?to=contact など）はそのまま。ほかのクエリは引き継がない。
export function keepAnalyticsExclusion(target, from) {
  const next = new URL(target);
  if (from.searchParams.getAll('analytics').includes('exclude') && !next.searchParams.getAll('analytics').includes('exclude')) {
    next.searchParams.append('analytics', 'exclude');
  }
  return next;
}
