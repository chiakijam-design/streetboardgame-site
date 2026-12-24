import { PUBLIC_LOCALES } from './src/generated/public-locales.js';
import { pvRegionMode } from './src/analytics/pv-regions.js';
import { GOOGLE_ANALYTICS_COUNTRIES } from './src/analytics/jp-ga4-policy.js';
import { pvPublicPath } from './src/analytics/pv-policy.js';
import { withSecurityHeaders, rewrittenPrivateHtmlPath } from './src/worker/security-headers.js';
import { handleScheduled } from './src/worker/scheduled.js';
import { inviteCardResponse } from './src/worker/invite-card-route.js';
import { retiredPageResponse, resultQrRedirect, htmlAliasRedirect, retiredGameResponse, legacyRedirect } from './src/worker/redirects.js';
import { workersDevAdminResponse, apiResponse } from './src/worker/api-routes.js';
import { packPageResponse, intlGuideResponse } from './src/worker/content-pages.js';
import { legalHistoryResponse, legalPageResponse } from './src/worker/legal-pages.js';
import { opsPageResponse } from './src/worker/ops-page.js';
import { infoPageResponse } from './src/worker/info-page-route.js';
import { localePageResponse } from './src/worker/locale-pages.js';
import { challengePageResponse } from './src/worker/challenge-pages.js';
import { assetResponse } from './src/worker/static-assets.js';
// LIVE ended (2026-10-23) and its code was removed (2026-11-15). The Durable
// Object classes stay as empty stubs so no deployment migration is needed.
export { LiveRoomCoordinator, LiveVoteShard } from './src/retired/durable-objects.js';

// Cloudflare Workers 静的サイト + ルーティング
// https://developers.cloudflare.com/pages/functions/advanced-mode/
//
// 現行の通常版、共通ページ、法務ページと静的アセットだけを配信する（LIVE版は2026-11-15に削除）。
// 廃止したゲームURLとAPIは互換転送せず404を返す。
// 2026-12-04（作り直し W1）：このファイルは入口（fetch・scheduled）と道の振り分けの順番だけ。各段の中身は src/worker/ にある。

export default {
  async fetch(request, env) {
    const pvMode = pvRegionMode(request.cf); // Capture trusted metadata before Request cloning.
    // 2026-12-04（Astra 見直し23）：国の一覧は src/analytics/jp-ga4-policy.js の GOOGLE_ANALYTICS_COUNTRIES（いまは日本だけ・動きは同じ）
    const googleRegion = GOOGLE_ANALYTICS_COUNTRIES.includes(request.cf?.country) ? { country: request.cf.country } : null;
    // These HTML documents are rewritten with a fresh nonce and choice UI.
    // A template's validator cannot validate the rewritten representation.
    // 2026-12-05（F1 Codex 06）：主催者用回答管理も同じ（前は条件付きの再読み込みで素材が 304 を返し、応答を作れずに止まった）
    const requestPathname = new URL(request.url).pathname;
    if (/^(?:GET|HEAD)$/.test(request.method) && (pvPublicPath(requestPathname, PUBLIC_LOCALES) || rewrittenPrivateHtmlPath(requestPathname))) {
      const headers = new Headers(request.headers);
      headers.delete('if-none-match');
      headers.delete('if-modified-since');
      request = new Request(request, { headers });
    }
    return withSecurityHeaders(await handleRequest(request, env), request, env, pvMode, googleRegion);
  },
  async scheduled(controller, env, context) {
    handleScheduled(controller, env, context);
  },
};

async function handleRequest(request, env) {
    const url = new URL(request.url);

    const isPublicHostname = url.hostname === 'streetboardgame.com'
      || url.hostname === 'www.streetboardgame.com';
    if (isPublicHostname && (url.protocol !== 'https:' || url.hostname !== 'www.streetboardgame.com')) {
      url.hostname = 'www.streetboardgame.com';
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    let rawPath;
    try {
      rawPath = decodeURIComponent(url.pathname);
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
      // Invalid percent escapes / UTF-8 are client errors, not Worker failures.
      // Do not reflect the request path or exception details in the response.
      return new Response(request.method === 'HEAD' ? null : 'Bad Request', {
        status: 400,
        headers: {
          'content-type': 'text/plain; charset=UTF-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow, noarchive',
        },
      });
    }
    const path = rawPath.replace(/\/+$/, '');
    // ここから先の段（src/worker/）は、この順番で調べる。自分の住所なら応答を返し、違えば次の段へ。
    // 順番を入れかえると応答が変わる（例：言語のページはクイズの画面より先、静的なファイルは最後）。
    { const routed = await retiredPageResponse(request, url, path); if (routed) return routed; }

    { const routed = await resultQrRedirect(request, url, path); if (routed) return routed; }

    { const routed = await inviteCardResponse(request, env, url, path); if (routed) return routed; }

    { const routed = await packPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await intlGuideResponse(request, env, url, rawPath); if (routed) return routed; }

    { const routed = await legalHistoryResponse(request, env, url, path); if (routed) return routed; }

    { const routed = await workersDevAdminResponse(request, url, path); if (routed) return routed; }

    { const routed = await htmlAliasRedirect(url, rawPath); if (routed) return routed; }

    { const routed = await apiResponse(request, env, path); if (routed) return routed; }

    { const routed = await localePageResponse(request, env, url, rawPath, path, handleRequest); if (routed) return routed; }

    { const routed = await challengePageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await retiredGameResponse(request, env, path); if (routed) return routed; }

    { const routed = await opsPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await legalPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await infoPageResponse(request, env, url, rawPath, path); if (routed) return routed; }

    { const routed = await legacyRedirect(url, path); if (routed) return routed; }

    return assetResponse(request, env, url, path);
}
