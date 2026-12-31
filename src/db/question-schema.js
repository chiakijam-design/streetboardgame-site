// お題の表（question_*）を作る・足りない列を足す D1 の文。2026-12-04（W3）：src/questions/api.js の ensureQuestionSchema を、
// env.REMOTE_DB を db と書きかえただけで、文も順番もそのまま移した（同じデータベースには1回だけ流す）。
// 2026-12-05（F1 Gemini 5）：覚えるのは「表づくりが終わったデータベース」だけ（WeakSet）。途中の処理（Promise）を
// ほかのリクエストと共有しない（Workers では別のリクエストの通信を待つとエラーになる）。失敗したら覚えずに次でやり直す。
const schemaReadyDatabases = new WeakSet();

export async function ensureQuestionSchema(db) {
  if (schemaReadyDatabases.has(db)) return;
  {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS question_catalog (
        question_id TEXT PRIMARY KEY, source_kind TEXT NOT NULL, source_ref TEXT, title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'みんなのお題', choices_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'approved', use_challenge INTEGER NOT NULL DEFAULT 0,
        use_live INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_submissions (
        submission_id TEXT PRIMARY KEY, source_mode TEXT NOT NULL, source_question_id TEXT,
        title TEXT NOT NULL, choices_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        submitted_at INTEGER NOT NULL, reviewed_at INTEGER, review_note TEXT, catalog_id TEXT,
        ip_hash TEXT NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_submission_limits (
        rate_key TEXT PRIMARY KEY, question_count INTEGER NOT NULL, expires_at INTEGER NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_submission_flags (
        submission_id TEXT PRIMARY KEY, flags_json TEXT NOT NULL, created_at INTEGER NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_reports (
        report_id TEXT PRIMARY KEY, question_id TEXT NOT NULL, reason TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '', reported_at INTEGER NOT NULL, ip_hash TEXT NOT NULL,
        UNIQUE (question_id, ip_hash)
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_question_reports_question
        ON question_reports (question_id, reported_at)`),
      // 2026-12-31：運営が公開に戻した時刻（通報はこれより後のものだけを数える）。migrations/0038 と同じ文
      db.prepare(`CREATE TABLE IF NOT EXISTS question_report_reviews (
        question_id TEXT PRIMARY KEY, reviewed_at INTEGER NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_selection_stats (
        question_id TEXT NOT NULL, mode TEXT NOT NULL,
        shown_count INTEGER NOT NULL DEFAULT 0, skip_count INTEGER NOT NULL DEFAULT 0,
        last_shown_at INTEGER, last_skipped_at INTEGER,
        PRIMARY KEY (question_id, mode)
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_report_rate_limits (
        rate_key TEXT PRIMARY KEY, window_start INTEGER NOT NULL,
        report_count INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_reporter_restrictions (
        reporter_hash TEXT PRIMARY KEY, reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
        expires_at INTEGER, revoked_at INTEGER
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS question_selection_events (
        event_key TEXT PRIMARY KEY, session_id TEXT NOT NULL, device_hash TEXT NOT NULL,
        ip_hash TEXT NOT NULL, question_id TEXT NOT NULL, mode TEXT NOT NULL,
        event TEXT NOT NULL, created_at INTEGER NOT NULL
      )`),
    ]).then(async () => {
      const columns = await db.prepare('PRAGMA table_info(question_catalog)').all();
      const names = new Set((columns?.results || []).map((column) => column.name));
      const additions = [];
      if (!names.has('quarantined_at')) additions.push('ALTER TABLE question_catalog ADD COLUMN quarantined_at INTEGER');
      if (!names.has('quarantine_reason')) additions.push("ALTER TABLE question_catalog ADD COLUMN quarantine_reason TEXT NOT NULL DEFAULT ''");
      if (!names.has('previous_status')) additions.push("ALTER TABLE question_catalog ADD COLUMN previous_status TEXT NOT NULL DEFAULT ''");
      for (const sql of additions) {
        // 同時に届いた別のリクエストが先に足していても止めない
        await db.prepare(sql).run().catch((error) => { if (!/duplicate column/i.test(String(error?.message || error))) throw error; });
      }
    });
    schemaReadyDatabases.add(db);
  }
}
