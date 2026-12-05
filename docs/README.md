# 資料の一覧（2026-12-05 更新）

文書もコードと同じリポジトリで管理する。コードを変えた PR では、そのことを書いた文書も同じ PR で直す。見直しでは、文書とコードがずれていないかも確かめ、ずれていたら直す（AGENTS.md の「文書の管理」）。`tests/unit/docs-drift.test.mjs` が、下の資料に書いたファイルの場所と設定の値が今のコードにあるかを毎回確かめる。

## 今の運用で使う資料

| 資料 | 中身 |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 今の作り：どのフォルダ・ファイルが何をするか（1枚） |
| [PRIVACY_OPERATIONS.md](./PRIVACY_OPERATIONS.md) | 自動削除・管理画面・外部サービスの設定と四半期点検 |
| [PRIVACY_INCIDENT_RESPONSE.md](./PRIVACY_INCIDENT_RESPONSE.md) | 個人情報の事故があったときの対応 |
| [ADVERTISING_PLACEMENT_POLICY.md](./ADVERTISING_PLACEMENT_POLICY.md) | 広告を出す4場面の方針 |
| [REGIONAL_PV_POLICY.md](./REGIONAL_PV_POLICY.md)・[GLOBAL_PV_MEASUREMENT.md](./GLOBAL_PV_MEASUREMENT.md) | 地域ごとのアクセス計測の方針 |
| [player-measurement.md](./player-measurement.md)・[play-daily-counts.md](./play-daily-counts.md)・[play-daily-actions.md](./play-daily-actions.md) | 遊んだ人数・日ごとの操作の数え方 |
| [records/](./records/) | データの直しの変更一覧（例：お題の質の直し） |
| [RELEASE.md](./RELEASE.md) | 出し方（main に入ると Workers Builds が本番に出す）・本番で開いて確かめる画面の一覧・戻し方・D1 を変える前の書き出し |
| [refactor/test-map.md](./refactor/test-map.md) | **完了の記録**。作り直しの前のテストの地図と W1（Worker の振り分け）の進み。今も使うのは、golden（今の応答の正解）の扱いと書き直し方の節 |
| [refactor/wata-split.md](./refactor/wata-split.md) | **完了の記録**。作り直し W2〜W4（2026-12-04）の分け方と順番・確かめ方。束を比べる道具の使い方は今も使う |
| [history/D1_MIGRATION_HISTORY.md](./history/D1_MIGRATION_HISTORY.md) | D1 の変更の記録。`history/` にあるが、移行を足したら末尾に書き足す（今も使う） |

## 当時の記録（history/）

[history/](./history/) には、日付つきの作業記録を残しています。書いた時点の状態（LIVE 版がまだあったころなど）のままなので、今の作りとは違う所があります。今の作りは [ARCHITECTURE.md](./ARCHITECTURE.md) と上の資料を見てください（`D1_MIGRATION_HISTORY.md` だけは今も書き足す）。

- 計測の資料（player-measurement・play-daily-counts・play-daily-actions）の LIVE 版の行は2026-12-04に外した。play-daily-counts の表の LIVE の列だけは、当時の数え方の記録として残している（今は数えていない）。
