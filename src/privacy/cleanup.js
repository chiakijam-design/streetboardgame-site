// Hourly Cron cleanup of personal data in REMOTE_DB.
// LIVE (games, purchases, creator assets, YouTube captions) was removed on
// 2026-11-15 together with its tables; a copy of those tables is kept offline.
export const PRIVACY_RETENTION = Object.freeze({
  challengeGameDays: 30,
  ga4Months: 14,
  contactMonths: 12,
});

export async function runPrivacyCleanup(env, now = Date.now()) {
  const summary = {
    expiredChallengeRooms: 0,
    deletedContactMessages: 0,
  };
  // 2026-12-31：1つ失敗しても残りの掃除は続け、最後にまとめて失敗として知らせる（前は後ろの掃除が全部止まった）
  const errors = [];
  if (env?.REMOTE_DB) await cleanupGameDatabase(env, now, summary, async (task) => {
    try { await task(); } catch (error) { errors.push(error); }
  });
  if (errors.length) throw new Error(`privacy-cleanup-failed: ${errors.map((error) => String(error?.message || error).slice(0, 200)).join(' / ')}`);
  return summary;
}

// D1 は1つの文に渡せる引数が100個まで。部屋の削除は部屋の番号に日時を1つ足すので、1組を99部屋にする。
// 2026-12-04（Astra 見直し01）：500部屋を1つの文で消そうとして、100部屋以上たまると削除が止まっていた。
export const EXPIRED_ROOM_SCAN_LIMIT = 500;
export const EXPIRED_ROOM_CHUNK_SIZE = 99;

async function cleanupGameDatabase(env, now, summary, attempt) {
  await attempt(() => deleteExpiredRooms(env, now, summary));
  // Transient, hashed rate-limit windows and expired operator sessions.
  await attempt(() => safeRun(env.REMOTE_DB, 'DELETE FROM rate_limits WHERE expires_at < ?', [now]));
  await attempt(() => safeRun(env.REMOTE_DB, 'DELETE FROM admin_sessions WHERE expires_at < ?', [now]));
  // 2026-11-22（Gemini 見直し32）：お題の選択の記録（IP・端末のハッシュ付き）は30日を過ぎたら消す。
  // 使い道は1時間の回数の確かめと重複よけだけ（数の合計は question_selection_stats に残る）
  await attempt(() => safeRun(env.REMOTE_DB, 'DELETE FROM question_selection_events WHERE created_at < ?', [now - 30 * 24 * 60 * 60 * 1000]));
  // Contact messages: the policy promises at most 12 months after resolution; we delete
  // 12 calendar months after receipt, which is never later than that.
  await attempt(async () => {
    summary.deletedContactMessages = changes(await safeRun(env.REMOTE_DB, 'DELETE FROM contact_messages WHERE created_at < ?', [contactCutoff(now)]));
  });
}

async function deleteExpiredRooms(env, now, summary) {
  const expiredChallenges = await safeRows(
    env.REMOTE_DB,
    `SELECT code FROM challenge_rooms WHERE expires_at < ? LIMIT ${EXPIRED_ROOM_SCAN_LIMIT}`,
    [now],
  );
  const codes = expiredChallenges.map((row) => String(row.code));
  for (let start = 0; start < codes.length; start += EXPIRED_ROOM_CHUNK_SIZE) {
    const chunk = codes.slice(start, start + EXPIRED_ROOM_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(',');
    // 参加者と部屋は同じバッチで消す（片方だけ消えた状態を残さない）。
    const results = await safeBatch(env.REMOTE_DB, [
      [`DELETE FROM challenge_participants WHERE room_code IN (${placeholders})`, chunk],
      [`DELETE FROM challenge_rooms WHERE code IN (${placeholders}) AND expires_at < ?`, [...chunk, now]],
    ]);
    summary.expiredChallengeRooms += changes(results?.[1]);
    // 「この仲間のクイズ」の印（2026-12-24）も一緒に消す
    await safeRun(env.REMOTE_DB, `DELETE FROM challenge_group_links WHERE code IN (${placeholders})`, chunk);
  }
}

export function contactCutoff(now) {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - PRIVACY_RETENTION.contactMonths);
  return date.getTime();
}

async function safeRows(db, sql, bindings = []) {
  try {
    const result = await db.prepare(sql).bind(...bindings).all();
    return result?.results || [];
  } catch (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
}

async function safeRun(db, sql, bindings = []) {
  try {
    return await db.prepare(sql).bind(...bindings).run();
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
}

async function safeBatch(db, statements) {
  try {
    const prepared = statements.map(([sql, bindings]) => db.prepare(sql).bind(...bindings));
    if (typeof db.batch === 'function') return await db.batch(prepared);
    const results = [];
    for (const statement of prepared) results.push(await statement.run());
    return results;
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
}

function isMissingTable(error) {
  return /no such table|does not exist/i.test(String(error?.message || error || ''));
}

function changes(result) {
  return Number(result?.meta?.changes || 0);
}
