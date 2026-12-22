# 作り直しの前のテストの地図（わたちゃん・2026-12-04）

> **完了の記録（2026-12-05）**：作り直し（W1〜W4）は 2026-12-04 に終わり、最後の見直し（F1・#116〜#123）も 2026-12-05 に終わった。この文書は当時の記録として残す。
> 下の表の「今の場所」の行番号は作り直しの前のもので、今のファイルとは合わない。今の作りは [../ARCHITECTURE.md](../ARCHITECTURE.md)。
> 今も使うのは「足した golden のテスト（P0-W）」と「golden がずれたとき」の節（golden の扱いと書き直し方）。

作り直し（W1〜W3）で分ける予定のファイルを、分けたい単位ごとに区切り、当時のテストがどこを守っていたかを書いたもの。
P0-W（安全網）で足した golden のテストもここに書く。作り直しの PR では、この表の「守っているテスト」が全部通ることを確かめた。

## 足した golden のテスト（P0-W）

「今の応答」を記録した正解（golden）と、毎回の応答を比べる。動きを変えない移動の PR では、golden は1文字も変わらないはず。

| テスト | golden | 固めているもの |
|---|---|---|
| `tests/unit/worker-routes-golden.test.mjs` | `tests/golden/worker-routes.json` | Worker の道（作った時は247でサイトマップは95ページ。2026-12-05 は248・96ページ。数は道やページを足すと増える。中身はサイトマップのページ＋転送・410・404・noindex・運営の画面・API の入口・静的ファイル・HEAD・国ごとの違い）の状態コード・見出し全部・本文の指紋・題・canonical・robots・h1 |
| `tests/unit/challenge-api-golden.test.mjs` | `tests/golden/challenge-api.json` | `src/challenge/api.js` の作る・参加・答える・まとめて送る・結果・管理・ボード・やり直し・操作の数・共有ボタン・共有から来た数・満員・30日の期限の応答（D1 と KV の両方）と、D1 に残る行 |
| `tests/unit/questions-api-golden.test.mjs` | `tests/golden/questions-api.json` | `src/questions/api.js` のお題の一覧・はやり・表示とスキップの数・お題の送信と1日の上限・通報と一時隔離・運営のログイン・一覧・審査・お題を直す・通報した人を止めるの応答と、D1 に残る行 |

共通の部品は `tests/helpers/golden.mjs`：

- 偽の D1：`migrations/` を番号順に全部入れたメモリの中の SQLite（本番と同じ表）。SQL の中の `'now'` は止めた時計を読む。
- 偽の ASSETS：リポジトリのファイルをそのまま配る。`.assetsignore` に書いたファイルは本番と同じく配らない（404）。GET・HEAD 以外は 405。本物と違う所（ETag・307 の転送・圧縮）は golden に入れない。
- 時計：2026-12-05 00:00 JST で止め、1手ごとに1秒進める。部屋のコード・鍵・ハッシュ・UUID・CSP の nonce は伏せる。組み立てのたびに変わるファイル名の印（`dist/…-HASH.js` など）も伏せるので、`challenge_game.js` を分けても HTML の golden は揺れない。道の名前（golden のキー）の中の同じ印も伏せる（2026-12-04 本人OK。例 `GET /dist/challenge_game-<hash>.js`）。束の中身が同じかは、golden ではなく束を比べる確かめで見る（`docs/refactor/wata-split.md`）。
- 外への通信は止めてある（本物のサービスを呼ばない）。

### golden がずれたとき

1. 動きを変えないはずの PR（移動・分割）なら、直しのほうがまちがっている。golden は書き直さない。
2. 動きを変える PR（不具合の直し・文言の直し）なら、差分を読み、意図した変化だけだと確かめてから書き直す：

```sh
UPDATE_GOLDEN=1 node --test tests/unit/worker-routes-golden.test.mjs
UPDATE_GOLDEN=1 node --test tests/unit/challenge-api-golden.test.mjs
UPDATE_GOLDEN=1 node --test tests/unit/questions-api-golden.test.mjs
```

書き直した `tests/golden/` の差分も同じ PR に入れ、PR の説明に「golden の何が変わったか」を書く。
1つの PR に「動きを変えない移動」と「動きを変える直し」を混ぜない（作り直しの計画〈リポジトリの外の PLAN.md〉の決まり5。今は `docs/RELEASE.md` の出し方の6）。

## `_worker.js`（W1：振り分けを役目ごとのファイルに）

行は 2026-12-04 の main。単体＝`tests/unit/`、e2e＝`tests/e2e/`。golden は全部の単位を通る。

| 単位 | 今の場所 | 守っている単体テスト | 守っている e2e | golden で固めた道の例 |
|---|---|---|---|---|
| 入口（fetch・scheduled） | 70〜89行 | worker-canonical-redirect・pv-regions・wata-cost-guard（scheduled） | global-pv | 国ごとの違い（JP・FR・US・DE・GB） |
| 正しいホストと https・壊れた % | 91〜118行 | worker-canonical-redirect・worker-url-decoding | なし | `http://streetboardgame.com/…`→301、`/%E0%A4%A`→400 |
| 終わったページ（410） | 117〜122行（`src/retired/live.js`） | pricing・crawl-health・public-html・worker-url-decoding | pricing | `/pricing`・`/live-challenge`・`/api/live/…`→410 |
| 10問パックのページ | 124〜140行 | search-copy・crawl-health・codex-review-20261121・seo-ai | seo・public-quality | `/challenge/library/<slug>`・`/ja/…`→301・`/fr/…`→301 |
| 英・西・葡の読みもの | 142〜153行 | codex-growth-20261127 | なし | `/en/guide`→301・`/en/guide/no-such-article`→404 |
| 改定前の規約 | 155〜175行 | crawl-health・codex-review-20261126 ほか | なし | `/legal-history/…`（noindex・no-store・案内の差し込み） |
| workers.dev では運営の画面を見せない | 176〜191行 | worker-admin-origin・measurement-exclusion | なし | `https://….workers.dev/question-ops`→404 |
| 「.html」で終わる住所・言語のトップの「/」 | 193〜214行 | public-html・multilingual-public・worker-url-decoding | seo | `/challenge.html`→301・`/en`→301・`/ja`→404 |
| API の振り分け | 216〜243行 | contact-api ほか（各 API は直接呼ぶテスト） | 多数（画面から） | `/api/questions/admin/session`→401・`/api/remote/…`→404 |
| 前もって作った言語のページ | 245〜274行 | precompiled-locales・precompiled-cpu-error-routes・precompiled-recorded-cpu-routes・multilingual-public | multilingual・i18n | `/fr/challenge`・`/en/challenge?room=…`（noindex・no-store） |
| その場で訳す言語のページ | 275〜319行 | i18n・public-html・multilingual-public・library-catalog | multilingual・i18n | `/de/terms`・`/de/no-such-page`→404（訳つき） |
| クイズの画面と共有ページの名前の差し込み | 321〜354行 | share-meta・library-catalog・seo-config | ほぼ全部 | `/challenge?room=ABCDEFGH`（名前入りの題）・`/challenge/manage`（noindex） |
| 昔のゲームの住所 | 356〜358行 | なし（golden で初めて固めた） | なし | `/love`・`/remote`→404 |
| 運営の画面 | 360〜376行 | seo-config・measurement-exclusion | question-operations ほか4本 | `/question-ops`（noindex・no-store・no-referrer） |
| 規約などのページ | 378〜400行 | legal-consistency・commerce-pages | public-quality | `/terms.html`→301・`/terms/`→301 |
| 説明ページ（About・製品版・遊び方）と構造化データ | 402〜495行・663〜951行 | public-html・seo-config・seo-ai・commerce-pages | two-modes・contact・pricing | `/about?to=contact`・`/product/`→301 |
| 昔の Wix の住所 | 497〜505行 | social-assets（一部） | なし | `/watachan`→301・`/contact`→301 |
| 静的なファイルとキャッシュ | 507〜537行 | seo-config・public-html・codex-growth-20261127 | home-performance | `dist/…`（1年）・`/llms.txt`・`/assets/locale-share-v2/…` |
| 404 のページ | 539〜557行 | public-html・search-copy・precompiled-locales | なし | `/no-such-page`・`HEAD /no-such-page` |
| 安全の見出し・計測の選び方・AdSense・言語の外枠 | 559〜661行 | analytics-guard・adsense・clarity-config・global-pv・jp-basic-ga4・pv-regions・precompiled-* | analytics・global-pv | 全部の道の見出し（CSP は golden の末尾の表） |

### W1 の進み

移すたびに、golden 3本が1つも変わらないこと（`UPDATE_GOLDEN` は使わない）を確かめる。

| PR | 移したもの | 移した先 | 読み先を向け直したテスト |
|---|---|---|---|
| 1本目（#86） | 安全の見出し（CSP・nonce・国ごとの計測の選び方・AdSense・言語の外枠・問題の字の先読み）と定期処理 | `src/worker/security-headers.js`・`src/worker/scheduled.js` | analytics-guard・clarity-config |
| 2本目（#87） | ページの SEO の印の書きかえ（題・説明・canonical・OGP・構造化データ・noscript・10問パック一覧の印・招待の og:url）と、説明ページ（遊び方・About・製品版）の中身 | `src/worker/page-meta.js`・`src/worker/info-pages.js` | なし（文字列で読むテストの対象は移していない） |
| 3本目（#88） | ない住所の案内ページ（404・訳つき）と、静的なファイルのキャッシュの決まり（1年キャッシュの名前の形・「?v=」つき・llms.txt・共有画像） | `src/worker/not-found.js`・`src/worker/static-assets.js` | codex-growth-20261127 |
| 4本目（#89） | 転送・410・昔の住所（終わったページ・組み立ての中間ファイル・「.html」の住所・言語のトップの「/」・昔のゲーム・昔の Wix）と、API の入口（workers.dev での運営の画面の遮断を含む） | `src/worker/redirects.js`・`src/worker/api-routes.js` | なし |
| 5本目（#90） | 10問パックのページ・英西葡の読みもの・改定前の規約・規約などのページ・運営の画面・説明ページの段 | `src/worker/content-pages.js`・`src/worker/legal-pages.js`・`src/worker/ops-page.js`・`src/worker/info-page-route.js` | seo-config・codex-review-20261126（パックの段・改定前の規約の段） |
| 6本目 | 言語のページ・クイズの画面・どの段にも当たらない住所の静的なファイル。使われていない jsonResponse を削除。tools/test-server.mjs の HASHED_BUILD_ASSET_PATH を本番と同じ1か所から読む | `src/worker/locale-pages.js`・`src/worker/challenge-pages.js`・`src/worker/static-assets.js` | codex-review-20261126（言語のページの段） |

W1 で `_worker.js` は 961行 → 約100行（入口と段の順番だけ）になった。表の上の「今の場所」の行番号は W1 の前のもの。

## `src/challenge/api.js`（W3：DB の読み書きを1か所に）

| 単位 | 今の場所 | 守っている単体テスト | e2e | golden |
|---|---|---|---|---|
| 振り分け・エラーの形（500 の traceId・429 の retry-after） | 23〜118行 | challenge・daily-actions-rate-limit | 画面から（KV） | 全手順 |
| 作る | 120〜156行 | challenge・challenge-length・challenge-client-flow | creator-action-order・challenge-early-finish ほか | 問題なし・空の問題文・答えの数・壊れた JSON・非公開のお題・3問 |
| 部屋を読む・管理・ボードを読む | 158〜202行 | challenge・challenge-auto-board | management-privacy・board-design | 鍵なし・違う鍵・ない部屋 |
| 参加 | 204〜259行 | challenge・challenge-auto-board | challenge-storage・i18n | 名前なし・戻る・自動ボードを後から選ぶ・満員（D1 は501人目・手元の KV は51人目） |
| 答える・まとめて送る | 327〜431行 | challenge・challenge-client-flow・challenge-length | challenge-early-finish・perfect-result | 範囲外・順番飛ばし・同じ答え・変えようとする・途中の結果 |
| ボードに載せる・外す・やり直す | 261〜325行 | challenge・challenge-auto-board | challenge-auto-board | 自動は外せない・やり直し中も前の点が残る・いちばん良い点のまま |
| 操作の数・共有ボタン・共有から来た数 | 433〜509行・1188行〜 | daily-actions-rate-limit・share-actions・codex-growth-20261127 | analytics-game-events | 外のサイト・大きすぎる・1分に13回目→429 |
| 結果と選ばれた数 | 511〜585行 | challenge-result・answer-stats | answer-crowd・result-layout | 2人まで見えない・3人で見える |
| 入力の整え・公開する形 | 587〜648行 | challenge | なし | 名前の制御文字と12文字の切り詰め |
| DB の読み書き（D1 と KV の2通り） | 650〜1132行 | challenge（D1・KV） | **KV だけ**（tools/test-server.mjs） | D1 の表の中身（部屋・参加者・お題の回数・日ごとの数・流量制限） |
| 流量制限（`rate-limit.js`） | 別ファイル | daily-actions-rate-limit | なし | 429 と retry-after |

W3 で D1 の文は表ごとに src/db/ へ移す（進みは `docs/refactor/wata-split.md`）。上の「DB の読み書き」の段の中で、D1 の文だけが移り、KV の動きは api.js に残る。

## `src/questions/api.js`（W3）

| 単位 | 今の場所 | 守っている単体テスト | e2e | golden |
|---|---|---|---|---|
| 振り分け・エラーの形 | 22〜101行 | question-moderation | question-operations | ない道・運営のない道・DB なし→503 |
| お題の一覧・はやり | 149〜180行・`trends.js` | question-moderation・question-trends | lazy-initial-load | 一覧（件数と指紋）・隔離のあとの一覧 |
| 表示とスキップの数・通行証 | 181〜294行 | question-moderation | なし | 通行証なし・書きかえ・違う送り元・同じものをもう一度 |
| お題の送信・1日の上限 | 103〜147行・573〜592行 | question-moderation | personal-question-batch | 同意なし・電話番号・重点審査の印・21問目→429 |
| 通報・一時隔離・通報した人を止める | 341〜465行 | question-moderation（一部） | なし | 共通のお題は通報できない・同じ端末・止めた人・重い理由で隔離 |
| 運営の一覧 | 296〜339行 | question-operations-performance・question-operations-read-budget | question-operations-pagination・read-budget | 一覧・審査待ちのページ |
| 審査・お題を直す | 467〜571行 | question-moderation | question-operations・skip-review | CSRF の印なし・もう一度審査・英語の採用 |
| 表の準備（ensureQuestionSchema・W3 で `src/db/question-schema.js` へ） | 697〜762行 | question-moderation（古い DB の直し） | なし | 全手順（最初の呼び出しで通る） |

## `challenge_game.js`（W2：画面ごと・状態・描画に分ける）

画面の DOM は単体の golden がないので、**e2e が頼り**（自動チェックで 6本並列・20〜30分）。分けた前後の束の同じさは `scripts/compare-bundle/compare.mjs` で確かめる（進みは `docs/refactor/wata-split.md`）。

| 単位 | 主な関数 | 守っている e2e | 守っている単体テスト |
|---|---|---|---|
| 起動・状態・描画の入口 | bootChallenge・startChallengeMode・initialMode・setState・render・bindEvents | two-modes・challenge-layout-stability・lazy-initial-load・home-performance | なし |
| 作る画面と下書き | createStartView・creatorEditView・creatorQuestionEditView・startCreate・captureCreator*・autoSaveCreatorEdit・skipCreatorQuestion・progressDots・jumpQuestion・resumeCreate・saveCreatorDraft | creator-action-order・challenge-early-finish・challenge-storage・six-fixes・management-privacy | challenge-client-flow・astra-short-quiz-count・challenge-start-copy |
| 自分のお題 | personal*・bindPersonalLibrary・updatePersonalSelection | personal-questions・personal-question-autosave・personal-question-batch・personal-question-history | personal-questions |
| 招待と共有 | manageView の招待部分・prepareInvitationImage・copyValue・trackChallengeShare | host-invite-share・instagram-link-share・share-cleanup | invite-share・challenge-invitation-count |
| 管理画面（答え合わせレポート） | manageView・hostConversationInsightsView・insightCardView・participantDetail・loadManageRoom | management-privacy・challenge-auto-board・multilingual・i18n | challenge-insights |
| 参加 | joinView・joinRoom・loadRoom・nameFieldError | challenge-storage・i18n・two-modes | challenge-participant-copy |
| 答える | questionView・answerQuestion・answerParticipantQuestion・syncParticipantProgress・previousQuestion | challenge-early-finish・challenge-storage・perfect-result・readability | challenge-client-flow |
| 結果と結果の画像 | resultView・answerCrowdView・結果の順番の表示・loadResult・createChallengeResultCanvas・resultSharePayload・celebratePerfectResult | result-layout・global-result-share・perfect-result・answer-crowd・share-cleanup | challenge-result・challenge-result-copy・result-share・story-image・challenge-perfect・quiz-feedback-sound |
| 理解度ボード | understandingBoard・rankingView・refreshBoard・boardLater* | board-design・challenge-auto-board | challenge-auto-board・challenge-client-flow |
| お題一覧・10問パック・はやり | libraryView・weeklyPacksView・recentQuestionTrendsView・publicQuestionExamplesView | lazy-initial-load・seo・public-quality・two-modes・six-fixes | library-catalog・question-packs・question-trends |
| 計測 | track*・schedule* | analytics・analytics-game-events・global-pv・indexing-interaction | analytics-events・analytics-guard・jp-basic-ga4 |
| 端末への保存 | readStorage・writeStorage・participantToken・manageHistory・saveRecentChallenge | challenge-storage・personal-question-autosave | challenge-client-flow |
| 文言・エラー・広告の場面 | errorMessage・errorView・setScreenTitle・currentAdCandidate | i18n・multilingual | display-copy・challenge-*-copy・adsense・ad-placement-policy |

## 作り直しで気をつけること（穴とあぶない所）

1. **e2e のテストサーバーはクイズを KV で動かす**（`tools/test-server.mjs`）。本番は D1。D1 の道を守るのは単体テストだけ（今回 `challenge-api-golden` で D1 の表の中身まで固めた）。W3 で D1 の読み書きを動かすときは、この golden と `challenge.test.mjs` の D1 のテストが頼り。
2. **ファイルを文字列として読む単体テストがある**。分けると「読み先」が変わるので、W1・W2 の PR で読み先だけを新しいファイルに向け直す（期待している中身は変えない。テストを書き換えて通すのではない）。
   - `challenge_game.js` を読む（W2 のあとは `tests/helpers/challenge-game-source.mjs` から、入口と `src/challenge-game/` のファイル全部を読む）：challenge-client-flow（関数を名前で切り出して動かす）・astra-short-quiz-count・challenge-invitation-count・challenge-participant-copy・codex-growth-20261127・codex-review-20261121・codex-review-20261126・jp-basic-ga4
   - `_worker.js` を読む：analytics-guard・clarity-config・codex-growth-20261127・codex-review-20261126・i18n・public-assets-boundary・seo-config
   - `src/challenge/api.js` を読む：codex-review-20261126
3. 昔のゲームの住所（`/love` など）と昔の Wix の住所は、golden を足すまで単体テストがなかった。
4. 偽の ASSETS は本物の Cloudflare と同じではない。本番での最後の確かめは `docs/RELEASE.md` の一覧で行う。
5. 定期実行（`scheduled` → `runPrivacyCleanup`）は privacy-cleanup・wata-cost-guard が守る。golden には入れていない。

## P0-W で見つけた気がかり（2026-12-05 に4つとも直した）

golden を作るときに見えた動き。直すかどうかは本人と相談してから（直すなら golden も同じ PR で書き直す）。

- `HEAD /about`（説明ページ）は本文つきで返している（ほかの道は HEAD で本文なし）。**直した**（2026-12-05 本人 OK。今は本文なし）。
- `/challenge/manage` と `/en/challenge/manage` の `cache-control`：**直した**（2026-12-05 F1 #117。今は全部の言語で `private, no-store`）。
- `/api/challenge/*`・`/api/questions/*` の JSON には `x-robots-tag` がない（`/api/remote/*`・`/api/contact`・運営のログインの API にはある）。**直した**（2026-12-05 本人 OK。今は `noindex, nofollow, noarchive`・`src/worker/api-routes.js`）。
- `/xx/challenge/library/<slug>`（ない言語）は案内ページでなく、ただの `Not Found` の文字で 404。**直した**（2026-12-05 本人 OK。今はほかの 404 と同じ案内ページ）。
