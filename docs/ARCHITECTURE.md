# 今の作り（わたちゃん・2026-12-05）

作り直し（W1〜W4・2026-12-04）と最後の見直し（F1・2026-12-05）のあとの、フォルダとファイルの役目を1枚にまとめたもの。
ファイルを足す・分ける・役目を変えたときは、同じ PR でここを直す。`tests/unit/docs-drift.test.mjs` が、`src/` の下のフォルダ全部と、`src/worker/`・`src/db/`・`src/challenge-game/` のファイル全部がここに書いてあるかを毎回確かめる。
作り直しの経緯（どう分けたか・どう確かめたか）は [refactor/wata-split.md](./refactor/wata-split.md) と [refactor/test-map.md](./refactor/test-map.md)（どちらも完了の記録）。

## 全体の流れ

- 本番は Cloudflare Workers の `streetboardgame`。`main` に入ると Workers Builds が本番に出す（出し方・確かめ方・戻し方は [RELEASE.md](./RELEASE.md)）。
- すべての要求を `_worker.js` が受け、決まった順番で `src/worker/` の段に渡す。どの段にも当たらない住所は静的なファイル（ASSETS）を返す。
- ブラウザの JavaScript は `tools/build-js.mjs`（esbuild）が入口ごとに束ね、名前に印をつけて `dist/` に置く。クイズの画面だけは2つ作る：全部入り（`challenge_game-…`・33言語の画面）と、訳の表を日本語と英語だけに絞った軽いもの（`challenge_game-ja-…`・`challenge.html`）。絞り方は `tools/ja-bundle.mjs`、差しかえは `src/i18n/public-html.js`。言語のページは `locale-pages/`・`locale-assets/` に前もって作る。組み立て結果もリポジトリにコミットし、自動チェックが作り直して差分が出ないことを確かめる。
- データは D1 の `REMOTE_DB`（本番の名前 `streetboardgame-remote`）。表の形は `migrations/` の番号順の SQL、読み書きの文は `src/db/`。

## 入口（リポジトリの一番上）

| ファイル | 役目 |
|---|---|
| `_worker.js` | Worker の入口。入口と段の順番だけを書く |
| `challenge_game.js`・`challenge.html` | クイズの画面（`/challenge`）の入口。一番外側の定数・状態（`state`）・起動・描画の入口（`render`・`setState`）だけ。中身は `src/challenge-game/` |
| `prototype_app.jsx`・`prototype_character.jsx`・`index.html` | トップ・遊び方・About・製品版の画面（React）。組み立て時に HTML を先に作る。新しい画面はこちらに作る。上のメニューは `SiteMenu`、下のリンクは `SiteFooter` |
| `home_entry.js` | トップの「作る」から作成の画面へ進む入口（`src/home/start.js`） |
| `question_ops.js`・`question_ops.html` | 運営の画面 `/question-ops`（お題の審査・編集） |
| `prototype_common_data.js`・`prototype_english_common_data.js` | 既定のお題（日本語・英語）。D1 の `question_catalog` と合わせてお題ライブラリになる |
| `analytics.js`・`global-pv.js` | 日本からの接続だけの GA4・Clarity と、Cookie を使わない Cloudflare の集計 |
| `viewport_recovery.js`・`pack-send.js` | 画面の拡大の戻し・10問パックのページの「送る」ボタン |
| `guide/` | 日本語の読みものと一覧。「みんなの答え」（`answers`・`answers-*`）・数字の読みもの（`data-*`）・編集方針は手で直さず、`src/content/answer-groups.js`・`answer-copy.js`・`answer-articles.js` と数字の `src/generated/answer-stats.js` から `tools/build-answer-pages.mjs` が作る。手書きの読みもののお題には `tools/build-guide-facts.mjs` が同じ数字を付ける（決まりは AGENTS.md「読みものの数字と日付」。画面の写しは `assets/guide/`）（英語・スペイン語・ポルトガル語の読みものは `src/content/intl-guides.js`）。1本足すときは、`guide/<名前>.html` のほかに `tools/build-js.mjs`（CSS の表）・`tools/update-sitemap-dates.mjs`・`sitemap.xml`・`llms.txt`・`src/analytics/pv-policy.js` の GUIDE_PATHS・`analytics.js` の guideRoutes（版の印もテストと一緒に上げる）・`guide/index.html` の一覧・サイトマップの数のテスト（単体と e2e）を同じ PR で直す |
| `terms.html`・`privacy.html`・`legal.html`・`content-guidelines.html`・`minor-policy.html`・`legal-history/` | 法務のページと、改定前の規約の控え |

## src/ ― Worker（サーバー）で動くもの

`src/worker/`：`_worker.js` の段ごとの中身（作り直し W1）。

| ファイル | 役目 |
|---|---|
| `security-headers.js` | すべての応答の安全の見出し・CSP・国ごとの計測の選び方・AdSense・言語の外枠 |
| `scheduled.js` | 定期処理（毎時の個人のデータの自動削除 `src/privacy/cleanup.js` を呼ぶだけ） |
| `redirects.js` | 転送・410・昔の住所（「.html」・昔のゲーム・昔の Wix）。`/contact` の転送で計測の除外の印を引き継ぐ |
| `invite-card-route.js` | 招待リンクのカードの名前入りの絵（/challenge-card/番号.png・日本語だけ）。描くのは `src/challenge/invite-card.js`、文字の形と背景を作るのは `tools/build-invite-card.py` |
| `api-routes.js` | API の入口。workers.dev では運営の画面と API を見せない |
| `content-pages.js` | 10問パックのページと英西葡の読みもの |
| `legal-pages.js` | 規約などのページと改定前の規約 |
| `ops-page.js` | 運営の画面 |
| `info-page-route.js`・`info-pages.js` | 説明ページ（遊び方・About・製品版）の段と、その題・説明・よくある質問 |
| `locale-pages.js` | 言語のページ（前もって作ったものと、その場で訳すもの） |
| `challenge-pages.js` | クイズの画面と、招待の共有ページの名前の差し込み |
| `page-meta.js` | ページの題・説明・canonical・OGP・構造化データの書きかえ |
| `not-found.js` | ない住所の案内ページ（404・訳つき） |
| `static-assets.js` | 静的なファイルとキャッシュの決まり。どの段にも当たらない住所は `assetResponse` が返す |

`src/db/`：D1 の文（SQL）を表ごとに1ファイル（表の名前の `_` を `-` にした名前・作り直し W3）。`challenge-rooms.js`・`challenge-participants.js`・`challenge-question-stats.js`・`question-catalog.js`・`question-submissions.js`・`question-submission-flags.js`・`question-submission-limits.js`・`question-selection-stats.js`・`question-selection-events.js`・`question-reports.js`（運営が公開に戻した時刻の表 `question_report_reviews` もここで読む。書くのは `question-catalog.js`）・`question-reporter-restrictions.js`・`question-report-rate-limits.js`。お題の表の準備は `question-schema.js`。

| フォルダ | 役目 |
|---|---|
| `src/challenge/` | クイズの API `api.js`（D1 のないとき・試験用サーバーでは KV で動く）と、画面とサーバーの両方が使うクイズの決まり（問題数の上限などの `contract.js`・パック `packs.js`・季節の10問パック `src/challenge/seasonal-packs.js`（日本語だけ・季節の間だけトップとお題ライブラリの上に出る。次の季節の足し方はファイルの先頭）・テーマ別の「○○編」`src/challenge/theme-packs.js`（日本語だけ）・同じ仲間が作ったクイズの一覧 `src/challenge/groups.js`（表の読み書きは `src/db/challenge-groups.js`）・結果・共有の題・流量制限） |
| `src/questions/` | お題の API `api.js` と、お題の一覧・言語の決まり `question-language.js`・質・安全・似たもの・はやり・運営の画面の部品 |
| `src/admin/` | 運営のログイン（合言葉＋二段階認証・`auth.js`） |
| `src/contact/` | お問い合わせの API |
| `src/analytics/` | 計測の決まり（日本だけの GA4 の国の一覧 `jp-ga4-policy.js`・Cloudflare の集計・日ごとの遊んだ数とシェアの数） |
| `src/ads/` | AdSense（承認済みの4場面だけ） |
| `src/privacy/`・`src/cost/`・`src/ops/`・`src/security/` | 個人のデータの自動削除・費用の見張り・運用ログ・送り元の鍵つきハッシュ |
| `src/retired/` | 終わった LIVE 版の 410 と、Durable Object の空の代役（`src/retired/durable-objects.js`） |

## src/ ― ブラウザ（画面）で動くもの

`src/challenge-game/`：クイズの画面の中身（作り直し W2）。束は入口の `challenge_game.js` から1本にまとめる。

| ファイル | 役目 |
|---|---|
| `src/challenge-game/views/` の10ファイル（`common.js`・`create.js`・`personal.js`・`question.js`・`manage.js`・`join.js`・`result.js`・`board.js`・`library.js`・`group.js`） | 画面（外枠・作る・自分のお題・答える・答え合わせレポート・参加・結果・理解度ボード・お題一覧・この仲間のクイズ） |
| `src/challenge-game/actions/` の5ファイル（`creator.js`・`participant.js`・`share.js`・`load.js`・`group.js`）と `events.js` | 操作（作る・下書き・役割の交代・参加して答える・招待・読み込み・仲間に見せる）と、ボタンの結びつけ `bindEvents` |
| `storage.js` | 端末への保存とリンク |
| `copy.js` | 文言の読み出し・エラーの文・結果の称号 |
| `analytics.js` | 画面の計測（次のクイズを作るまでの `trackNextQuiz` を含む）と広告の場面 |
| `result-image.js` | 結果の画像と、共有に渡すもの |

| フォルダ | 役目 |
|---|---|
| `src/home/` | トップから作成の画面へ進む |
| `src/platform/` | 共有・画像の保存・QR（初めて使うときに読み込む）・音・振動・端末への保存・作った人への「新しく◯人が答えました」`src/platform/new-answers.js`・アプリ版（Capacitor） |
| `src/core/`・`src/components/` | 点数の数え方・答えの見直しの分類と、結果の答えの詳しい表示の形・古い端末にない命令の代わり `src/core/old-browsers.js` |
| `src/product/` | 製品版（カードゲーム）の情報 |

## src/ ― 文言と読みもの

| フォルダ | 役目 |
|---|---|
| `src/i18n/` | 34言語の表示。翻訳データ `catalogs/*.json`（`tools/build-translation-assets.mjs` で作る）・引き方 `runtime.js`・`shell.js`・言語の一覧と検索に出す4言語 `locales.js`・画面ごとの固定の文 `*-copy.js`・英語の昔の言いかえ（表 `legacy-ui-text.js`・決まり `legacy-patterns.js`・引き方 `legacy-copy.js`。作り直し W4）・フッターの読みもの `footer-guide-link.js` |
| `src/daily-quiz/` | 1人で遊べる「みんなの答え当て」毎日3問。出すお題の決まり `src/daily-quiz/pick.js` と画面 `src/daily-quiz/daily_quiz.js`。ページは `tools/build-answer-pages.mjs` が作る |
| `src/content/` | 検索に出す4言語の書き下ろしの読みもの（トップ・`/challenge`・パックのページ・英西葡の読みもの）。翻訳データを通さない。About・製品版・運営者情報に足す説明は `src/content/info-copy.js`（差し込みは `src/content/search-copy.js` の `injectInfoCopy`。言語のページを作るときは日本語の分を `removeInfoCopy` で外してからその言語の文を入れる）。10問パックと英西葡の読みものの上のメニューは `src/content/search-copy.js` の `siteMenu`。テーマ別の「○○編」の文は `src/content/theme-copy.js`、季節の10問パックの文とトップの入口は `src/content/seasonal-copy.js`（トップへの差し込みは `src/worker/static-assets.js`） |
| `src/generated/` | 組み立てで作るファイル。手で直さない |

## 組み立て・道具・データ・テスト

| 置き場 | 中身 |
|---|---|
| `tools/` | 組み立て（入口は `tools/build-js.mjs`。`pnpm run build`）・訳の確かめ（`tools/check-translation-catalogs.mjs`）・サイトマップの日付（`tools/update-sitemap-dates.mjs`）・手元の試験用サーバー（`tools/test-server.mjs`。クイズは KV で動く）ほか・「みんなの答え」の数字を作り直す `tools/build-answer-stats.mjs`（集計の文は `tools/answer-stats/`。手順は AGENTS.md） |
| `scripts/compare-bundle/` | 分ける前と後の束を比べる道具（動きを変えない移動の PR で使う） |
| `migrations/` | `REMOTE_DB` の表の形（番号順。足すだけ）。変更の記録は [history/D1_MIGRATION_HISTORY.md](./history/D1_MIGRATION_HISTORY.md) |
| `migrations-purchases/` | 購入用 D1 の移行の記録（LIVE 版とともに使うのをやめ、Worker にはつないでいない） |
| `data/` | 組み立てに使う元のデータ（訳の元・サイトマップの元など） |
| `tests/unit/`・`tests/e2e/`・`tests/golden/`・`tests/helpers/` | 単体テスト（`node --test`）・画面のテスト（Playwright）・今の応答の正解（golden）・共通の部品 |
| `dist/`・`locale-pages/`・`locale-assets/` | 組み立て結果（コミットする・手で直さない） |
