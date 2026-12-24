// 招待リンクのカードの絵 /challenge-card/<クイズの番号>.png（日本語の招待だけ・2026-12-24）。
// 名前と問題数は、番号からデータベースを読んで決める（住所に名前を入れさせないので、ほかの人の名前の絵は作れない）。
// 絵は1時間だけ配信側に置く。描けないとき・見つからないときは、今までの共通の絵へ送る。
import { inviteCardName, renderInviteCard } from '../challenge/invite-card.js';
import { readRoomShareInfo } from '../challenge/share-meta.js';

const COMMON_CARD = '/assets/ogp-challenge-v4.jpg?v=20261115-jpg';
const PRIVATE_ROBOTS = 'noindex, nofollow, noarchive';

export async function inviteCardResponse(request, env, url, path) {
  const match = /^\/challenge-card\/([A-Z2-9]{8})\.png$/.exec(path);
  if (!match) return undefined;
  if (!/^(?:GET|HEAD)$/.test(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}${path}`);
  const kept = await cache?.match(key).catch(() => null);
  if (kept) return request.method === 'HEAD' ? new Response(null, kept) : kept;
  const info = await readRoomShareInfo(env, match[1]);
  const name = info && inviteCardName(info);
  let image = null;
  if (name) {
    try {
      const readPart = async (file) => {
        const part = await env.ASSETS.fetch(new Request(`${url.origin}/assets/invite-card/${file}`));
        if (part.status !== 200) throw new Error(`invite card part ${part.status}`);
        return part;
      };
      image = await renderInviteCard(readPart, name, info.count);
    } catch {
      image = null;
    }
  }
  if (!image) return new Response(null, { status: 302, headers: { location: url.origin + COMMON_CARD, 'cache-control': 'no-store', 'x-robots-tag': PRIVATE_ROBOTS } });
  const response = new Response(image, { headers: { 'content-type': 'image/png', 'content-length': String(image.size), 'cache-control': 'public, max-age=3600', 'x-robots-tag': PRIVATE_ROBOTS } });
  if (cache) await cache.put(key, response.clone()).catch(() => {});
  return request.method === 'HEAD' ? new Response(null, response) : response;
}
