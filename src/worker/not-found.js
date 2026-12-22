// 2026-12-04（作り直し W1）：_worker.js から移した、ない住所の案内ページ（404・言語ごとの訳つき）。中身は変えていない。
import { localizePublicHtml } from '../i18n/public-html.js';

// 2026-12-22（見直し ③19）：案内ページの元は 404.html（組み立てで locale-pages/not-found.html に写す）。404.html そのものは配らない
// （配ると /404 が 200 で開けてしまう。/locale-pages/ は Worker が 404 を返すので外から直接は開けない）。
export async function renderNotFound(request, env, locale = 'ja') {
  const origin = new URL(request.url).origin;
  const headers = {
    'content-type': 'text/html; charset=UTF-8',
    'cache-control': 'no-cache, must-revalidate',
    'x-robots-tag': 'noindex, follow',
  };
  if (request.method === 'HEAD') return new Response(null, { status: 404, headers });
  const template = await env.ASSETS.fetch(new Request(new URL('/locale-pages/not-found.html', origin)));
  let html = await template.text();
  if (!template.ok) headers['content-type'] = 'text/plain; charset=UTF-8';
  else if (locale !== 'ja') {
    try {
      const dictionary = await env.ASSETS.fetch(new Request(new URL(`/locale-assets/${locale}.json`, origin)));
      if (dictionary.ok) html = localizePublicHtml(html, await dictionary.json(), new URL(`/${locale}/`, origin), [], { errorPage: true });
    } catch { /* 訳が読めなくても案内ページを返す。 */ }
  }
  return new Response(html, { status: 404, headers });
}
