// 2026-12-04（作り直し W1）：_worker.js から移した、すべての応答に付ける安全の見出しと、HTML の最後の手直し。
// CSP（nonce つき）・計測の選び方（国ごと）・AdSense・言語の外枠・問題の字の先読み。中身は移しただけで変えていない。
import { injectQuestionFontWarmup } from '../challenge/font-warmup.js';
import { localeFromPath } from '../i18n/locales.js';
import { localizePublicHtml, localizedAssetRoute, injectPublicLocaleShell } from '../i18n/public-html.js';
import { PUBLIC_LOCALES } from '../generated/public-locales.js';
import { injectGooglePolicy } from '../analytics/passive-policy.js';
import { japanGA4Mode } from '../analytics/jp-ga4-policy.js';
import { injectPVChoice, pvPublicPath } from '../analytics/pv-policy.js';
import { adsenseConfigFor, injectAdsenseConfig, ADSENSE_CSP } from '../ads/adsense-config.js';

// Clarity load-balances collection across a-z. Allow only HTTPS collection
// paths, rather than every subdomain or every path on those hosts.
const CLARITY_COLLECT_SOURCES = Array.from('abcdefghijklmnopqrstuvwxyz',
  (letter) => `https://${letter}.clarity.ms/collect`).join(' ');

// 2026-12-05（F1 Codex 06）：計測の対象ではないが、テンプレートを書き換えて返す HTML（主催者用回答管理）。
export function rewrittenPrivateHtmlPath(path) {
  const parts = String(path || '').split('/').filter(Boolean);
  if (PUBLIC_LOCALES.includes(parts[0])) parts.shift();
  return parts.join('/') === 'challenge/manage';
}

export async function withSecurityHeaders(response, request, env, pvMode = 'consent', googleRegion = null) {
  if (response.status === 101 || response.webSocket) return response;
  const headers = new Headers(response.headers);
  const isHtml = /text\/html/i.test(headers.get('content-type') || '');
  if (isHtml) headers.set('content-type', 'text/html; charset=UTF-8');
  const nonce = isHtml ? createCspNonce() : '';
  const requestPath = request ? new URL(request.url).pathname : '';
  // Manual Web Analytics sends to this exact collector path. Only eligible
  // public documents may connect; private/admin/API responses keep their CSP.
  const pvCollector = isHtml && response.ok && !env?.__STATIC_HTML_BUILD && pvPublicPath(requestPath, PUBLIC_LOCALES)
    ? ' https://cloudflareinsights.com/cdn-cgi/rum' : '';
  if (pvCollector) {
    headers.delete('etag');
    headers.delete('last-modified');
  }
  // AdSense (off until ADSENSE_ENABLED=true): only Japanese connections on
  // the public game pages that can show one of the four approved scenes.
  const adsense = isHtml && response.ok && !env?.__STATIC_HTML_BUILD ? adsenseConfigFor(env, requestPath, googleRegion) : null;
  const sensitivePath = /^\/(?:[a-zA-Z-]+\/(?:challenge|live-challenge)(?:\/|$)|challenge(?:\/|$)|live(?:-ops)?|question-ops|api(?:\/|$))/.test(requestPath);
  headers.set('content-security-policy', [
    "default-src 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `script-src 'self'${nonce ? ` 'nonce-${nonce}' 'strict-dynamic'` : ''} https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms${adsense ? ' ' + ADSENSE_CSP.script : ''}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src 'self' data: blob: https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://c.clarity.ms https://c.bing.com/c.gif${adsense ? ' ' + ADSENSE_CSP.img : ''}`,
    `connect-src 'self' blob: https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.google.com/g/collect ${CLARITY_COLLECT_SOURCES}${pvCollector}${adsense ? ' ' + ADSENSE_CSP.connect : ''}`,
    "form-action 'self'",
    adsense ? `frame-src ${ADSENSE_CSP.frame}` : "frame-src 'none'",
    "media-src 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "report-uri /api/security/csp-report",
  ].join('; '));
  headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  headers.set('x-frame-options', 'DENY');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-permitted-cross-domain-policies', 'none');
  headers.set('origin-agent-cluster', '?1');
  headers.set('referrer-policy', sensitivePath ? 'no-referrer' : 'strict-origin-when-cross-origin');
  headers.set('permissions-policy', 'accelerometer=(), autoplay=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), picture-in-picture=(), serial=(), usb=(), xr-spatial-tracking=()');
  if (isHtml) {
    headers.set('cross-origin-opener-policy', 'same-origin');
    headers.set('cross-origin-resource-policy', 'same-origin');
  }
  // 2026-12-05（F1 Codex 06）：主催者用回答管理（/challenge/manage・言語つきも）は計測の対象ではないが、
  // 同じく nonce・言語を書き換えた HTML なので、キャッシュしない（AGENTS.md「HTML はキャッシュしない」）。
  if (isHtml && response.ok && !env?.__STATIC_HTML_BUILD && (pvPublicPath(requestPath, PUBLIC_LOCALES) || rewrittenPrivateHtmlPath(requestPath))) {
    // Apply to GET and HEAD; never share country-specific rewritten HTML.
    // Underlying static assets retain their independent cache policy.
    headers.delete('etag');
    headers.delete('last-modified');
    headers.set('cache-control', 'private, no-store');
    headers.set('cdn-cache-control', 'no-store');
    headers.set('cloudflare-cdn-cache-control', 'no-store');
  }
  if (adsense) {
    // Country-specific HTML must never be shared through a cache.
    headers.set('cache-control', 'private, no-store');
    headers.set('cdn-cache-control', 'no-store');
    headers.set('cloudflare-cdn-cache-control', 'no-store');
  }
  let body = response.body;
  if (isHtml && response.body) {
    body = await response.text();
    if (new URL(request.url).searchParams.has('room') && headers.get('x-robots-tag') === 'noindex, nofollow, noarchive') {
      body = body.replace(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/gi, '')
        .replace(/<\/head>/i, '<meta name="robots" content="noindex, nofollow, noarchive"></head>');
    }
    // Public account ownership verification only; this does not load ads.
    body = body.replace(/<meta\b(?=[^>]*\bname=["']google-adsense-account["'])[^>]*>/gi, '')
      .replace(/<\/head>/i, '<meta name="google-adsense-account" content="ca-pub-8959934584200203"></head>');
    const locale = localeFromPath(requestPath);
    if (response.ok && PUBLIC_LOCALES.length > 2 && localizedAssetRoute(requestPath)) {
      if (locale === 'ja') body = injectPublicLocaleShell(body, new URL(request.url), PUBLIC_LOCALES);
      else if (locale === 'en' && !body.includes('window.__WATACHAN_I18N__=') && !body.includes('data-watachan-locale-catalog')) {
        const dictionary = await env.ASSETS.fetch(new Request(new URL('/locale-assets/en.json', request.url), { method: 'GET' }));
        if (!dictionary.ok) return new Response('Translation unavailable', { status: 503, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
        try { body = localizePublicHtml(body, await dictionary.json(), new URL(request.url), PUBLIC_LOCALES); }
        catch { return new Response('Translation unavailable', { status: 503, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } }); }
      }
    }
    // Only fixed, public paths get the optional measurement UI. Keep generated
    // locale HTML unchanged: insert at the existing response/nonce pass.
    if (response.ok && !env?.__STATIC_HTML_BUILD) {
      body = injectQuestionFontWarmup(body, new URL(request.url));
      body = injectGooglePolicy(body, pvPublicPath(new URL(request.url).pathname, PUBLIC_LOCALES) ? googleRegion : null);
      body = injectPVChoice(body, new URL(request.url), locale, PUBLIC_LOCALES, pvMode, japanGA4Mode(googleRegion));
      body = injectAdsenseConfig(body, adsense);
    }
    body = body.replace(/<script\b(?![^>]*\bnonce=)/gi, `<script nonce="${nonce}"`);
    headers.delete('content-length');
    headers.delete('content-encoding');
  }
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

function createCspNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
