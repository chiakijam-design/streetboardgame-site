# 作り直し W2・W3・W4 の分け方と順番（わたちゃん・2026-12-04）

> **完了の記録（2026-12-05）**：W3（#95）・W2（#97〜#99）・W4（#100）は 2026-12-04 に終わった（W1 の進みは [test-map.md](./test-map.md)）。この文書は当時の記録として残す。
> 今の作り（どのフォルダ・ファイルが何をするか）は [../ARCHITECTURE.md](../ARCHITECTURE.md)。今も使うのは、束を比べる道具 `scripts/compare-bundle/compare.mjs` の使い方（W2 の「守ること」の3と、W4 の確かめ方）。
> 下の行数・件数（約340行など）は当時のもの。作り直しのあとの見直し（Astra・F1）で、分けたファイルにも直しが入っている。

どれも「中身を変えない移動」だけ。動きを変える直しは混ぜない（作り直しの計画〈リポジトリの外の PLAN.md〉の決まり5。今は `docs/RELEASE.md` の出し方の6）。
どの PR でも、golden 3本（`tests/unit/worker-routes-golden.test.mjs`・`tests/unit/challenge-api-golden.test.mjs`・`tests/unit/questions-api-golden.test.mjs`）が1つも変わらないこと・単体テストと e2e が全部通ることを確かめる。
テストの地図は `docs/refactor/test-map.md`。

## 順番（全部完了）

1. W3（DB の読み書きを表ごとのファイルに）を先にする（#95 で完了）。サーバーの中だけの移動で、ブラウザに出す束（dist）が変わらないので、golden 3本でそのまま確かめられる。
   - W3-1：`src/challenge/api.js` の D1 の文 17
   - W3-2：`src/questions/api.js` の D1 の文 32 と、表の準備（作る文 10・列を見る文 1・足す列の文 3）
2. W2（クイズの画面 `challenge_game.js` を画面ごと・状態・描画・文言の読み出しに分ける）。その前に golden のキーの印を伏せる（下の「golden のキーの印」）（#96・#97〜#99 で完了）
3. W4（文言の整理）（#100 で完了）

## W3：D1 の文を表ごとのファイルに

- 置き場は src/db/ の、表ごとに1ファイル（表の名前の `_` を `-` にした名前）。
- 文（SQL）は1文字も変えない（空白も同じ）。`prepare(…).bind(…).run()/first()/all()` をそのまま関数に包み、呼ぶ側は同じ値を同じ順に渡す。
  KV で動くときの動き（テストサーバーと D1 のないとき）は api.js に残す。
- 移す前後で、`prepare(` に渡す文と SQL の断片（`completionBoardUpdate` の `sql`）を全部取り出して並べ、1文字も同じことを機械で確かめる（PR の説明に結果を書く）。
- 前と違う所は1つだけ：`await hashToken(…)` などの値を、`prepare` を呼ぶ前に作るようになった（前は `prepare` のあと `bind` の引数の中で作っていた）。どちらも外から見える動きはない（D1 の `prepare` は文を用意するだけ・`hashToken` は計算だけ）。
- データベースの形（表・列・索引）は変えない。

| PR | 移したもの | 移した先 |
|---|---|---|
| W3-1 | `src/challenge/api.js` の D1 の文 17（部屋・参加者・お題の回数・お題の一覧の読み取り）と、参加者の文の断片を作る `completionBoardUpdate` | `src/db/challenge-rooms.js`・`src/db/challenge-participants.js`・`src/db/challenge-question-stats.js`・`src/db/question-catalog.js` |
| W3-2 | `src/questions/api.js` の D1 の文 32（お題の一覧・送られたお題と重点審査の印・表示とスキップの数と1回ずつ・通報・通報した人の制限・通報の回数の枠・送る1日の上限）と、表の準備 `ensureQuestionSchema`（作る文 10・列を見る文 1・足す列の文 3。`env.REMOTE_DB` を `db` と書きかえただけ） | `src/db/question-catalog.js`・`src/db/question-submissions.js`・`src/db/question-submission-flags.js`・`src/db/question-selection-stats.js`・`src/db/question-selection-events.js`・`src/db/question-reports.js`・`src/db/question-reporter-restrictions.js`・`src/db/question-report-rate-limits.js`・`src/db/question-submission-limits.js`・`src/db/question-schema.js` |

W3-2 で、呼ぶ側は元の `bind` の引数の式を、そのままの順で関数に渡している（値も順番も同じ）。お題を送るときの一括（送られたお題と重点審査の印の2つの表を1回で書く `batch`）は、2つの表にまたがるので api.js に残し、文を用意する所だけを各表のファイルにした。
公開の一覧（`readQuestionSelectionStats`）と運営の一覧（`readQuestionSelectionStatsForOperations`）は、空白だけが違う同じ問い合わせ。文を1文字も変えない決まりなので、2つのままにしている。

`src/challenge/rate-limit.js`・`src/analytics/` などほかのファイルの D1 の文は、W3 の対象（2つの api.js）ではないので今は動かさない。

## W2：`challenge_game.js` の分け方

ブラウザに出す束は今と同じ1本（`dist/challenge_game-*.js`）のまま。組み立て（`tools/build-js.mjs`）の入口も `challenge_game.js` のまま変えない。分けたファイルは esbuild が1本に束ねる。

- 入口（challenge_game.js）：一番外側の変数・状態（`state`）・起動（`bootChallenge`・`startChallengeMode`）・描画の入口（`render`・`setState`）。
- 端末への保存・リンク：保存の関数と、その定数。
- 文言の読み出し：`escapeHtml`・`numberedCopy`・`errorMessage`・`setScreenTitle`・結果の称号と共有の文。
- 計測と広告の場面：`track*`・`schedule*`・`currentAdCandidate`。
- 結果の画像：結果カードの絵と、共有に渡すもの。
- 画面（views）：作る・自分のお題・管理（答え合わせレポート）・参加・答える・結果（演出を含む）・理解度ボード・お題一覧。
- 操作（actions）：作る・答える・読み込み・共有・画面のボタンの結びつけ（`bindEvents`）。

守ること：

1. 一番外側の「関数でない文」（定数・変数・起動時に動く文）は、入口の中で今の順番のまま残す。移すのは関数と、その関数だけが書きかえる変数・ただの値の定数だけ。
   esbuild は一番外側の `const`・`let` を `var` にして束ねるので、宣言より前に呼ばれると値は `undefined` になる。たとえば `manageHistory` は起動の途中（`MANAGE_KEEP_MS` の宣言より前）に呼ばれ、今は30日の期限で消さずに読む。作り直しの間は動きを変えないため入口に残したが、2026-12-05（F1 Gemini 7）に、起動の最初から30日の期限が効くよう `src/challenge-game/storage.js` へ移した（動きを変える直し）。
2. 変数を書きかえる関数は、その変数と同じファイルに置く（ES モジュールでは読み込んだ変数に代入できない）。`state` を書きかえるのは `setState` だけ。
3. 確かめ方：分ける前と後の束を、縮めない設定（本番と同じ esbuild の設定で `minify` だけ外す）で作り、
   - 関数が名前ごとに1文字も同じ
   - 関数でない文の並びが同じ（移した値の定数と変数は、同じ文が別の所にあればよい）
   - 元からある部品（src/i18n/ など）の中身と並びが同じ
   - 元からある部品との境目もふくめた1本の初期化の並びが同じ（内側の文と外側の部品が入れかわったら違いにする・2026-12-04 Astra 見直し14。中身は `scripts/compare-bundle/compare-core.mjs`、テストは `tests/unit/astra-20261204-compare-bundle.test.mjs`。W2 の3本目を、この確かめを足した道具で比べ直しても違いは0件だった）
   を機械で確かめる。そのうえで e2e（6本）で画面を確かめる。
   道具は `scripts/compare-bundle/compare.mjs`（基準は `origin/main`。git のコミットのファイルだけで前の束を作るので、作業中のファイルは混ざらない）：

   ```sh
   node scripts/compare-bundle/compare.mjs --moved 移した宣言の名前,…
   ```

   「移した宣言」は、PR の説明に名前を全部書く（ただの値の定数と、それを書きかえる関数といっしょに移した変数だけ）。
   分けたファイルどうしの束の中の並びは、ファイルを足すと変わってよいので、`--moved` には src/challenge-game/ にある移した宣言を（前の PR の分も）全部書く。W2 を終えた時点の全部は25：W2-1 の12・W2-2 の10・W2-3 の3（下の表）。
4. `challenge_game.js` を文字列で読む単体テスト8本は、読み先を「入口と分けたファイル全部」に向け直す（期待する中身は変えない）。
   `tools/export-localization-source.mjs`・`tools/prepare-translation-corpus.mjs`（訳の元の棚卸し）の読むファイルにも、分けたファイルを足す。
   単体テストは `tests/helpers/challenge-game-source.mjs` から読む（入口と src/challenge-game/ のファイル全部）。
5. 入口で使う名前がなくなった部品も、`import './…';` の形で前と同じ順番に読み込む（束の中の部品の並びを変えない）。

| PR | 移したもの | 移した先 | 束の比べ |
|---|---|---|---|
| W2-1 | 端末への保存とリンク（26）・文言の読み出し（7）・計測と広告の場面（14）・結果の画像（8）。関数43と、移した宣言12（`BOARD_LATER_KEY`・`BOARD_LATER_KEEP_MS`・`BOARD_LATER_MAX`・`MANAGE_KEEP_MAX`・`SINGULAR_FIXES`・`trackedCreatorQuestions`・`dailyReportObserver`・`LIBRARY_LONG_BROWSE_MS`・`libraryBrowseStartedAt`・`libraryLongBrowseCompleted`・`libraryBrowseTimer`・`libraryScrollListener`） | `src/challenge-game/storage.js`・`src/challenge-game/copy.js`・`src/challenge-game/analytics.js`・`src/challenge-game/result-image.js` | 関数132が1文字も同じ・関数でない文57の並びが同じ・ほかの部品53が同じ |
| W2-2 | 画面（views）：外枠・読み込み中・エラー・名前の欄（6）・作る画面（7）・自分のお題（8）・答える（1）・管理と答え合わせレポート（8）・参加（1）・結果と演出（19）・理解度ボード（5）・お題一覧（6）。関数51と、移した宣言10（`personalStorage`・`personalLibrarySnapshot`・`resultFeedbackKey`・`resultFeedbackObserver`・`resultFeedbackTimer`・`resultFeedbackQueue`・`resultFeedbackBusy`・`PERFECT_POPUP_DELAY_MS`・`perfectPopupTimer`・`closePerfectPopup`） | `src/challenge-game/views/` の9ファイル（`src/challenge-game/views/common.js`・`create.js`・`personal.js`・`question.js`・`manage.js`・`join.js`・`result.js`・`board.js`・`library.js`） | 関数132が1文字も同じ・関数でない文47の並びが同じ・ほかの部品53が同じ |
| W2-3 | 操作（actions）：作る・下書き・役割の交代（18）・参加して答える・やり直し（7）・招待のコピーと画像（4）・読み込み（5）と、画面のボタンの結びつけ `bindEvents`。関数34と、移した宣言3（`pendingRoleSwap`・`dailyResultAttempt`・`invitationImage`） | `src/challenge-game/events.js`・`src/challenge-game/actions/creator.js`・`participant.js`・`share.js`・`load.js` | 関数132が1文字も同じ・関数でない文44の並びが同じ・ほかの部品53が同じ |

W2 のあと、入口の `challenge_game.js` は約2,950行から約340行になった。残るのは一番外側の定数・変数・状態（`state`）と、`initialMode`・`readCreatorQuickStart`・`setState`・`render`・`reportQuestion`（`allCards` を書きかえるので入口に置く）・`bootChallenge`・`startChallengeMode`。
見つけたこと：`src/challenge-game/actions/load.js` の `loadLibrary` はどこからも呼ばれていなかった（前から。束には入らない）。2026-12-04（Astra 見直し13）に消した。公開の `/api/challenge/library` はそのまま。

2026-12-04（Astra 見直し18）：問題数の上限 `MAX_QUIZ_QUESTIONS` と自動掲載の方式 `AUTOMATIC_BOARD_POLICY` は、起動の処理を含まない `src/challenge/contract.js` に置き、画面とサーバーの両方がそこから読む。入口の `src/challenge-game/` の部品が入口（`challenge_game.js`）から状態を読み戻す形（Astra 見直し12）は、状態を別の部品へ分けるときに次に触る部品から順に外す（一度に全部は作り替えない）。

### golden のキーの印（2026-12-04 本人OK で解決）

`tests/unit/worker-routes-golden.test.mjs` は、道の名前（golden のキー）に組み立てた束の名前の印をそのまま入れていた（例 `GET /dist/challenge_game-RBH67JRN.js`）。
W2・W4 で束の中身の並びが変わると、働きが同じでも印が変わり、golden のキーがずれる。
2026-12-04 本人OK で、キーの中の印も本文と同じく伏せるようにした（golden の差分は、束・CSS・言語の部品の3つのキーの書き方だけ）。
住所ごとの応答（状態・見出し・中身の指紋・題など）は今までどおり全部比べる。束の中身が同じかは、上の3の「束を比べる確かめ」で見る。

## W4：文言の整理

`src/i18n/legacy-copy.js`（英語のページで、翻訳データより先に引く昔の言いかえ・約43KB）は、表・決まり・引き方が1つのファイルに混ざっていた。中身を変えずに3つに分けた。

| ファイル | 中身 |
|---|---|
| `src/i18n/legacy-ui-text.js` | 言いかえの表 `UI_TEXT`（日本語の文 → 英語の文・436組）。文は1文字も変えない |
| `src/i18n/legacy-patterns.js` | 数や名前が入る文の決まり `translatePattern`（正規表現） |
| `src/i18n/legacy-copy.js` | 引き方 `translateLegacyEnglish` だけ（呼ぶ側の `src/i18n/runtime.js` は変えない） |

確かめたこと：

- 束の比べ：この3つのファイルを「まとまり」にして、文言を使う束の入口ぜんぶ（`challenge_game.js`・`src/i18n/shell.js`・`home_entry.js`・`prototype_app.jsx`・`question_ops.js` ほか）で比べ、関数・文・ほかの部品が同じ：

  ```sh
  node scripts/compare-bundle/compare.mjs --entry home_entry.js --group src/i18n/legacy-copy.js,src/i18n/legacy-ui-text.js,src/i18n/legacy-patterns.js
  ```

- 表の中身：前と後の表を読み、436組が同じ（並べたものの指紋も同じ）。
- 34言語の訳：`pnpm run check:translations` が通り、組み立てた `locale-assets/` は変わらない（生成物の差分は束の名前だけ）。
- 訳の元の棚卸しの道具（`tools/export-localization-source.mjs`）は、表を `src/i18n/legacy-ui-text.js` から読むようにした。

表の中には、終わった LIVE 版の文なども残っている。消すと英語の表示が変わるおそれがあるので、作り直しでは消さない（消すなら動きを変える直しとして別に）。
