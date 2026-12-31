import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import {
  buildRecentQuestionGroups,
  getQuestionTrendMetrics,
  recordQuestionSelections,
  startOfJstWeek,
} from '../../src/questions/trends.js';

function d1Adapter(sqlite) {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bindings: [],
        bind(...bindings) {
          this.bindings = bindings;
          return this;
        },
        async first() {
          return statement.get(...this.bindings) || null;
        },
        async all() {
          return { results: statement.all(...this.bindings) };
        },
        async run() {
          const result = statement.run(...this.bindings);
          return { meta: { changes: Number(result.changes) } };
        },
      };
    },
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  };
}

test('今週は日本時間の月曜0時から始まる', () => {
  assert.equal(
    new Date(startOfJstWeek(Date.parse('2026-07-27T08:00:00+09:00'))).toISOString(),
    '2026-07-26T15:00:00.000Z',
  );
  assert.equal(
    new Date(startOfJstWeek(Date.parse('2026-08-02T23:59:59+09:00'))).toISOString(),
    '2026-07-26T15:00:00.000Z',
  );
});

test('採用済みカードだけから4分類を作り、無効IDは結果へ混ぜない', () => {
  const cards = [
    {
      id: 'Q1', title: '今週のお題', choices: ['1', '2', '3', '4', '5'],
      selectionShownCount: 20, selectionSkipCount: 1,
    },
    {
      id: 'Q2', title: '新しいお題', choices: ['1', '2', '3', '4', '5'],
      selectionShownCount: 10, selectionSkipCount: 2,
    },
  ];
  const groups = buildRecentQuestionGroups(cards, {
    weeklySelections: [
      { questionId: 'DISABLED', selectedCount: 100 },
      { questionId: 'Q2', selectedCount: 3 },
      { questionId: 'Q1', selectedCount: 8 },
    ],
    recentApprovals: [
      { questionId: 'DISABLED', addedAt: 999 },
      { questionId: 'Q2', addedAt: 200 },
      { questionId: 'Q1', addedAt: 100 },
    ],
  });
  assert.deepEqual(groups.weekly.map(({ card }) => card.id), ['Q1', 'Q2']);
  assert.deepEqual(groups.lowSkip.map(({ card }) => card.id), ['Q1', 'Q2']);
  assert.deepEqual(groups.recent.map(({ card }) => card.id), ['Q2', 'Q1']);
  assert.equal(Object.values(groups).flat().some(({ card }) => card.id === 'DISABLED'), false);
});

test('作成回数を週単位で保存し、最近の採用だけを返す（LIVE回答分散は2026-11-15に廃止）', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE question_catalog (
      question_id TEXT PRIMARY KEY, source_kind TEXT NOT NULL, source_ref TEXT,
      title TEXT NOT NULL, category TEXT NOT NULL, choices_json TEXT NOT NULL,
      status TEXT NOT NULL, use_challenge INTEGER NOT NULL, use_live INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )
  `);
  const insert = sqlite.prepare(`
    INSERT INTO question_catalog VALUES (?, 'candidate', ?, ?, 'テスト', '["1","2","3","4","5"]', ?, 1, 1, ?, ?)
  `);
  insert.run('Q1', 'Q1', '採用中', 'approved', 100, 300);
  insert.run('Q2', 'Q2', '無効', 'disabled', 200, 400);
  const env = { REMOTE_DB: d1Adapter(sqlite) };
  const now = Date.parse('2026-07-27T12:00:00+09:00');

  // 2026-12-31：自作・編集のお題（USR…）は数えない
  await recordQuestionSelections(env, [{ id: 'Q1' }, { id: 'Q2' }, { id: 'USR17670000000001' }], 'challenge', now);
  await recordQuestionSelections(env, [{ id: 'Q1' }], 'live', now);

  const metrics = await getQuestionTrendMetrics(env, 'ja', now);
  assert.deepEqual(metrics.weeklySelections, [
    { questionId: 'Q1', selectedCount: 2 },
    { questionId: 'Q2', selectedCount: 1 },
  ]);
  // 2026-12-31：新着は追加した日（100）。あとで直しただけ（300）では新着に上がらない。運営がはじめて直した標準のお題（0）は入れない
  assert.deepEqual(metrics.recentApprovals, [{ questionId: 'Q1', addedAt: 100 }]);
  insert.run('Q3', 'Q3', 'あとで足した', 'approved', 250, 250);
  sqlite.prepare("INSERT INTO question_catalog VALUES ('Q4', 'static', 'Q4', '標準', 'テスト', '[]', 'approved', 1, 1, 0, 900)").run();
  assert.deepEqual((await getQuestionTrendMetrics(env, 'ja', now)).recentApprovals.map((row) => row.questionId), ['Q3', 'Q1']);
  assert.equal('liveResponses' in metrics, false);
});
