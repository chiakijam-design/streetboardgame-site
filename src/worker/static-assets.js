// 2026-12-04（作り直し W1）：_worker.js から移した、静的なファイルのキャッシュの決まり。中身は移しただけで変えていない。
// 1年キャッシュするのは、中身の指紋が名前に入ったファイル（dist・react・翻訳の台本）と「?v=」つきのファイルだけ。
// HASHED_BUILD_ASSET_PATH は tools/test-server.mjs（e2e のテストサーバー）もここから読む（同じ決まりを1か所に）。
import { hiddenQuestionIds, stripHiddenQuestions } from '../questions/hidden-public.js';
import { injectHomeCopy } from '../content/search-copy.js';
import { injectSeasonalBand } from '../content/seasonal-copy.js';
import { renderNotFound } from './not-found.js';

// 2026-12-05（F1 Gemini 11）：QR の部品（assets/vendor/qrcode-<指紋>.js）も、_headers の直配信と同じく1年。
// 2026-11-27 (Codex review 11/26 #2-12): translation scripts are named by a hash of their content (tools/build-public-locale-pages.mjs), so they are cached for a year too.
export const HASHED_BUILD_ASSET_PATH = /^\/(?:dist\/(?:[a-z0-9_]+(?:-ja)?-[a-z0-9]{8}\.js|[a-z0-9-]+-[a-f0-9]{12}\.css)|assets\/vendor\/(?:react(?:-dom)?\.production\.min|qrcode)-[a-f0-9]{12}\.js|locale-assets\/[a-z]{2}(?:-[A-Za-z]{4})?-[a-f0-9]{12}\.js)$/i;
const VERSIONED_STATIC_ASSET_PATH = /\.(?:css|js|png|jpe?g|svg|webp|woff2)$/i;

// ASSETS から受け取った静的なファイルの応答に、キャッシュと種類の見出しを付ける（_worker.js の handleRequest の最後の段）。
export function staticAssetResponse(response, url, path) {
  if (response.ok && (path === '/llms.txt' || /^\/assets\/locale-share-v2\/[a-z-]+\.jpg$/i.test(path))) {
    const headers = new Headers(response.headers);
    if (path === '/llms.txt') headers.set('content-type', 'text/plain; charset=UTF-8');
    else headers.set('cache-control', 'public, max-age=86400, stale-while-revalidate=604800');
    return new Response(response.body, { status: response.status, headers });
  }

  if (response.ok && (HASHED_BUILD_ASSET_PATH.test(url.pathname) || isVersionedStaticAsset(url))) {
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'public, max-age=31536000, immutable');
    return new Response(response.body, { status: response.status, headers });
  }

  return response;
}

function isVersionedStaticAsset(url) {
  const version = String(url.searchParams.get('v') || '');
  return VERSIONED_STATIC_ASSET_PATH.test(url.pathname)
    && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(version);
}

// ここまでのどの段でもない住所：静的なファイルを返す（日本語のトップには読みものを入れる・ないものは 404 の案内ページ）
export async function assetResponse(request, env, url, path) {
  // 静的アセットをそのまま返す (env.ASSETS は wrangler.jsonc の assets binding)
  const response = await env.ASSETS.fetch(request);

  // トップ（日本語）：最初の画面の下、フッターの上に読みものを入れる（2026-11-16）
  if (path === '' && response.ok && /text\/html/i.test(response.headers.get('content-type') || '')) {
    const headers = new Headers(response.headers);
    headers.delete('etag');
    headers.delete('content-length');
    return new Response(request.method === 'HEAD' ? null : stripHiddenQuestions(injectSeasonalBand(injectHomeCopy(await response.text(), 'ja')), await hiddenQuestionIds(env)), { status: 200, headers });
  }

  // 2026-12-04（Astra 見直し09）：日本語の読みもの（/guide/）も、審査で非公開にしたお題の行（data-qid）を外す。
  // 記事ならではの助言の行には印がないので、そのまま読める。
  if (/^\/guide(?:\/|$)/.test(path) && request.method !== 'HEAD' && response.ok && /text\/html/i.test(response.headers.get('content-type') || '')) {
    const html = await response.text();
    const headers = new Headers(response.headers);
    headers.delete('etag');
    headers.delete('content-length');
    return new Response(html.includes('data-qid=') ? stripHiddenQuestions(html, await hiddenQuestionIds(env)) : html, { status: response.status, headers });
  }

  // 存在しないURLは、検索エンジンにも正しく伝わる404ページを返す
  if (response.status === 404) {
    return renderNotFound(request, env);
  }

  return staticAssetResponse(response, url, path);
}
