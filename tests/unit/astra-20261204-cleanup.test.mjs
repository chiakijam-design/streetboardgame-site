// 2026-12-04（Astra 見直し01）：期限切れの部屋が100件以上たまっても、毎時の自動削除が最後まで進むこと。
// D1 の「1文の引数は100個まで」を模擬した DB で確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as cleanup from '../../src/privacy/cleanup.js';

const { runPrivacyCleanup, contactCutoff } = cleanup;

const NOW = 1_800_000_000_000;
const D1_MAX_BOUND_PARAMETERS = 100;

function setup(expiredRooms) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE challenge_rooms (code TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE challenge_participants (room_code TEXT NOT NULL, participant_id TEXT NOT NULL);
    CREATE TABLE rate_limits (rate_key TEXT PRIMARY KEY, window_start INTEGER, request_count INTEGER, expires_at INTEGER NOT NULL);
    CREATE TABLE admin_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE question_selection_events (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
    CREATE TABLE contact_messages (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
  `);
  const room = sqlite.prepare('INSERT INTO challenge_rooms VALUES (?, ?)');
  const participant = sqlite.prepare('INSERT INTO challenge_participants VALUES (?, ?)');
  for (let index = 0; index < expiredRooms; index += 1) {
    const code = `OLD${String(index).padStart(5, '0')}`;
    room.run(code, NOW - 1);
    participant.run(code, `p${index}`);
  }
  room.run('NEWROOM1', NOW + 1);
  participant.run('NEWROOM1', 'keep');
  sqlite.prepare("INSERT INTO rate_limits VALUES ('old', 0, 1, ?)").run(NOW - 1);
  sqlite.prepare("INSERT INTO contact_messages VALUES ('c-old', ?)").run(contactCutoff(NOW) - 1);
  const statement = (sql, args) => {
    if (args.length > D1_MAX_BOUND_PARAMETERS) throw new Error('too many SQL variables');
    const stmt = sqlite.prepare(sql);
    return { async run() { return { meta: { changes: Number(stmt.run(...args).changes) } }; },
      async all() { return { results: stmt.all(...args) }; } };
  };
  const db = {
    prepare(sql) { return { bind(...args) { return statement(sql, args); } }; },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try { const results = []; for (const item of statements) results.push(await item.run()); sqlite.exec('COMMIT'); return results; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  return { sqlite, db };
}

const count = (sqlite, sql) => sqlite.prepare(sql).get().n;

for (const expired of [99, 100, 101, 500]) {
  test(`期限切れの部屋が${expired}件でも、部屋・参加者を消し、後ろの削除まで進む`, async () => {
    const { sqlite, db } = setup(expired);
    const summary = await runPrivacyCleanup({ REMOTE_DB: db }, NOW);
    assert.equal(summary.expiredChallengeRooms, expired);
    assert.equal(summary.deletedContactMessages, 1);
    assert.equal(count(sqlite, 'SELECT count(*) n FROM challenge_rooms'), 1);
    assert.equal(count(sqlite, 'SELECT count(*) n FROM challenge_participants'), 1);
    assert.equal(count(sqlite, 'SELECT count(*) n FROM rate_limits'), 0);
  });
}

test('500件を超える分は、次の回に続けて消す', async () => {
  const { sqlite, db } = setup(650);
  assert.equal((await runPrivacyCleanup({ REMOTE_DB: db }, NOW)).expiredChallengeRooms, 500);
  assert.equal(count(sqlite, 'SELECT count(*) n FROM challenge_rooms'), 151);
  assert.equal((await runPrivacyCleanup({ REMOTE_DB: db }, NOW)).expiredChallengeRooms, 150);
  assert.equal(count(sqlite, 'SELECT count(*) n FROM challenge_rooms'), 1);
  assert.equal(count(sqlite, "SELECT count(*) n FROM challenge_participants WHERE room_code <> 'NEWROOM1'"), 0);
});

test('1組は99部屋まで（部屋の削除に日時を1つ足しても100個に収まる）', () => {
  assert.equal(cleanup.EXPIRED_ROOM_CHUNK_SIZE + 1 <= D1_MAX_BOUND_PARAMETERS, true);
});
