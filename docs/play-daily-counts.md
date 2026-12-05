# 個人情報を持たない日別プレイ集計

> 2026-12-04 追記：LIVE 版は2026-10-23に終了し、2026-11-15にプログラムと本番 D1 の表を削除した。この資料の LIVE の行・列は当時のもので、今は数えていない。「通常版」と書いていた所は、2026-12-05 にクイズ（/challenge）に直した（今はこの呼び方を使わない）。

## 保存と定義

正本は既存D1 `streetboardgame-remote` の `play_daily_counts`。
長期保存する列は `day / mode / metric / count` のみ。日付はAsia/Tokyo。
名前、回答、点数、部屋コード、参加者ID、IP、Cookie、GA4識別子は含まない。
個人の重複排除をしないため「人数」ではなく「延べ回数」として報告する。
元のゲームデータの保存・削除期限は変更しない。

| metric | クイズ challenge | LIVE live（当時の記録） |
|---|---|---|
| rooms_created | 問題（1〜10問）と正解の保存成功 | ゲーム保存成功 |
| participants_joined | 参加登録成功（再開は除外） | 視聴者参加登録成功 |
| plays_started | 各挑戦で最初の回答を受理（参加だけは除外） | 視聴者の最初の回答を受理 |
| plays_completed | 全問（1〜10問）回答の完了（再挑戦を含む） | 設定された全問への回答完了 |
| retries | 完了済み挑戦のリセット成功 | 使用しない |
| rooms_started | 使用しない | lobbyからvoting/answeringへの遷移 |
| rooms_completed | 使用しない | completeへの初回遷移 |
| votes_recorded | 使用しない | 受理した回答数 |

LIVEの「全問回答」と「配信者の進行完了」は別指標。
月をまたぐ開始／完了があるので、同じ月の完了/開始は同一参加集団の完了率ではない。
GA4・Stripe売上とも別定義。購入や決済設定には触れない。
クイズの一括送信・逐次送信の双方を集計する。

## 集計経路

- D1のクイズの経路はSQLトリガーで、元の書き込みと一緒に確定する。
- 再送、結果の再表示、回答更新だけでは加算しない。元の書き込みのロールバック時は集計も戻る。
- 当時の記録：LIVE のリアルタイム経路と再送用の表 `play_daily_live_streams` は、2026-11-15 に LIVE といっしょに削除した（`migrations/0033_remove_live.sql`）。今の月次の読み取りには入れない（2026-12-04）。

## 月次診断での読み取り

```powershell
$dailyPlayQuery = (Get-Content -Encoding UTF8 tools/query-play-daily.sql | Where-Object { $_ -notmatch '^\s*--' }) -join ' '
pnpm dlx wrangler@latest d1 execute streetboardgame-remote --remote --command "$dailyPlayQuery" --json
```

`--file` はリモート一括実行の概要だけが返る場合があるため、集計結果の取得には `--command` を使う。
`tools/query-play-daily.sql` の文は、今の全部の移行を入れた空の DB で最後まで通ることを `tests/unit/astra-20261204-docs.test.mjs` で毎回確かめる。

指定期間（1日実行は暦月、16日実行は前月16日〜当月15日）で `day` を絞る。

```sql
SELECT mode, metric, SUM(count) AS count
FROM play_daily_counts
WHERE day >= '2026-10-16' AND day <= '2026-11-15'
GROUP BY mode, metric ORDER BY mode, metric;
```

`play_daily_meta` の `d1_started_at` / `realtime_started_at` と取得日時を必ず添える。
導入日、未完了の当日、導入前、障害期間は完全な1日として扱わない。
集計開始後の正常な完了日で行がなければ、その指標の保存済み件数は0。
導入前の行がないことを0件や「利用者なし」と解釈しない。
削除済みデータの復元や、不明な初回回答日時の推定バックフィルはしない。
本番でCodexが作成した検証データも、このカウンターでは自動除外できない。
検証はローカルで行い、本番に模擬プレイを作らない。

## 反映と復旧

既存の全マイグレーションは一括適用せず、この追加SQLだけを対象にする。
DBの既存行や他の設定は変更しない。先にローカル検証し、既存スキーマ・Workerバージョンを控える。
旧Workerはトリガーを含む保存件数に対応していないため、反映順序は
集計テーブル・ランダムカーソル用トリガー → 対応済みWorker → 残りのゲーム用トリガー。
戻す場合は先に `play_daily_%` のトリガーだけを削除し、Workerを直前のバージョンへ戻す。
保存済みの集計テーブルは削除しない。再適用時は開始時刻・停止期間を明記する。
