// 「この仲間のクイズ」（2026-12-24 本人 OK・改善案10）：答えた人が自分のクイズを作ったとき、同じ仲間の理解度ボードに並べる。
// - 並ぶのは、作った人が自分で「この仲間に見せる」を押したクイズだけ。いつでも外せる。もとのクイズは、押していないので並べない。
// - 押せるのは、もとのクイズに最後まで答えた人だけ（参加の鍵で確かめる）。
// - リンクを知っている人には、作った人の名前と問題の数が見える。答え・点数・鍵は出さない。悪い言葉の名前は並べない。
import { deleteGroupLinkRow, readGroupLinkRow, readGroupQuizRows, saveGroupLinkRow } from '../db/challenge-groups.js';
import { isUnsafeShareName } from './share-name.js';

export const GROUP_LIST_LIMIT = 30;
const kvKey = (code) => `challenge-group:${code}`;

// 読めないときは一覧を出さないだけにして、もとの画面は止めない
export async function groupQuizzes(env, code, now = Date.now()) {
  try {
    const rows = env.REMOTE_DB
      ? ((await readGroupQuizRows(env.REMOTE_DB, code, now, GROUP_LIST_LIMIT))?.results || [])
        .map((row) => ({ code: row.code, creatorName: row.creator_name, questionCount: Number(row.question_count) }))
      : await kvQuizzes(env, code, now);
    return rows.filter((row) => row.creatorName && !isUnsafeShareName(row.creatorName));
  } catch {
    return [];
  }
}

export async function groupShared(env, code) {
  try {
    if (env.REMOTE_DB) return Boolean(await readGroupLinkRow(env.REMOTE_DB, code));
    return Boolean((await env.CHALLENGE_KV.get(kvKey(code), { type: 'json' }))?.group);
  } catch {
    return false;
  }
}

export async function joinGroup(env, code, sourceCode, now = Date.now()) {
  if (env.REMOTE_DB) return saveGroupLinkRow(env.REMOTE_DB, code, sourceCode, now);
  const group = (await env.CHALLENGE_KV.get(kvKey(sourceCode), { type: 'json' }))?.group || sourceCode;
  const root = (await env.CHALLENGE_KV.get(kvKey(group), { type: 'json' })) || {};
  await env.CHALLENGE_KV.put(kvKey(group), JSON.stringify({ ...root, codes: [code, ...(root.codes || []).filter((item) => item !== code)] }));
  return env.CHALLENGE_KV.put(kvKey(code), JSON.stringify({ ...((await env.CHALLENGE_KV.get(kvKey(code), { type: 'json' })) || {}), group }));
}

export async function leaveGroup(env, code) {
  if (env.REMOTE_DB) return deleteGroupLinkRow(env.REMOTE_DB, code);
  const own = (await env.CHALLENGE_KV.get(kvKey(code), { type: 'json' })) || {};
  if (!own.group) return null;
  const root = (await env.CHALLENGE_KV.get(kvKey(own.group), { type: 'json' })) || {};
  await env.CHALLENGE_KV.put(kvKey(own.group), JSON.stringify({ ...root, codes: (root.codes || []).filter((item) => item !== code) }));
  return env.CHALLENGE_KV.put(kvKey(code), JSON.stringify({ codes: own.codes || [] }));
}

// D1 のないとき（手元の試し用サーバー）だけ
async function kvQuizzes(env, code, now) {
  const own = (await env.CHALLENGE_KV.get(kvKey(code), { type: 'json' })) || {};
  const joined = own.group ? (await env.CHALLENGE_KV.get(kvKey(own.group), { type: 'json' }))?.codes || [] : [];
  const codes = [...new Set([...joined, ...(own.codes || [])])];
  const rooms = await Promise.all(codes.filter((item) => item !== code).slice(0, GROUP_LIST_LIMIT)
    .map(async (item) => [item, await env.CHALLENGE_KV.get(`challenge:${item}`, { type: 'json' })]));
  return rooms.filter(([, room]) => room && Number(room.expiresAt) > now)
    .map(([item, room]) => ({ code: item, creatorName: room.creatorName, questionCount: room.cards.length }));
}
