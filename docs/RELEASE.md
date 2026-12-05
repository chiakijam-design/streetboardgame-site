# 出し方・確かめ方・戻し方（わたちゃん）

2026-12-04 作成（作り直しの安全網 P0-W）。本番は Cloudflare Workers の `streetboardgame`（https://www.streetboardgame.com）。

## 出し方

1. 作業はブランチで行い、PR を作る（base は `main`）。`main` に直接 push しない。
2. `pnpm run build` を流し、組み立てたファイル（`dist/`・`locale-pages/`・`locale-assets/`・`src/generated/` など）も全部コミットする。
   自動チェックの最初の段は「組み立て結果がコミット済みと同じか」を見る。
3. 手元で確かめる：`node --test tests/unit/*.test.mjs`・`git diff --check`。e2e（`pnpm run test:e2e`）は重いので、自動チェックに任せてよい。
4. 自動チェック（GitHub Actions の「Build, translations and unit tests」と e2e 6本・CodeQL・Dependency audit・Workers Builds の試し組み立て）が全部合格したら、squash でマージする。合格しないものはマージしない。
   e2e は Playwright のブラウザと OS の部品（.deb）を `actions/cache` で覚えている（キーは Playwright の版）。取り込みの段だけ、失敗・時間切れなら1回やり直す（`.github/workflows/tests.yml`）。
5. **`main` に入ると Cloudflare の Workers Builds が本番に出す**（1〜2分）。手で `wrangler deploy` は打たない。
6. 1つの PR に「動きを変えない移動」と「動きを変える直し」を混ぜない。移動の PR では golden（`tests/golden/`）が変わらないこと。
   golden の扱いは `docs/refactor/test-map.md`。

## D1 を変える前（本番のデータベース `streetboardgame-remote`）

1. **必ず書き出して控える**：

   ```sh
   npx wrangler d1 export streetboardgame-remote --remote --output=wata-d1-YYYYMMDD-HHMM.sql
   ```

   控えは `G:\マイドライブ\個人事業関連\claude保管庫\` の下に置く。毎晩の自動バックアップが動いていることも確かめる。
2. 変更は**足すだけ**（新しい表・列・索引）。消す・名前を変える・まとめて書き換える（DROP・列の削除・UPDATE/DELETE の一括）は本人の OK なしでしない。
3. 変更は `migrations/` に次の番号の SQL として足し、`npx wrangler d1 migrations apply streetboardgame-remote --remote` で当てる（番号つきの変更を `d1 execute` で直接流さない）。当てたあと `npx wrangler d1 migrations list streetboardgame-remote --remote` が空であることを確かめる。当てたら `docs/history/D1_MIGRATION_HISTORY.md` の末尾に、日付・ファイル・足したものを書き足す。
4. コードより先に D1 を足す（新しいコードが新しい列を読む前に、列があるようにする）。古いコードは足した列を読まないので、戻してもこわれない。

## 確かめ方（出したあと・本番）

本番に書き込む操作（クイズを作る・参加する・送る）はしない。開くだけ。同じサイトは2秒以上あけて開く。

| 開く住所 | 期待 |
|---|---|
| https://www.streetboardgame.com/ | 200・トップ |
| https://www.streetboardgame.com/challenge | 200・クイズを作る画面 |
| https://www.streetboardgame.com/challenge/library | 200・10問パックの一覧 |
| https://www.streetboardgame.com/challenge/library/easy-first-meeting | 200・パックのページ |
| https://www.streetboardgame.com/challenge-guide | 200 |
| https://www.streetboardgame.com/about | 200 |
| https://www.streetboardgame.com/about?to=contact | 200・About が開き、お問い合わせの欄まで動く |
| https://www.streetboardgame.com/product | 200 |
| https://www.streetboardgame.com/terms ・ /privacy ・ /legal | 200 |
| https://www.streetboardgame.com/guide/ | 200・読みもの |
| https://www.streetboardgame.com/en/ ・ /en/challenge ・ /en/guide/ | 200・英語 |
| https://www.streetboardgame.com/es/ ・ /fr/challenge | 200（fr は noindex） |
| https://www.streetboardgame.com/sitemap.xml ・ /robots.txt ・ /llms.txt | 200 |
| https://www.streetboardgame.com/api/challenge/library | 200・JSON |
| https://www.streetboardgame.com/api/questions/catalog | 200・JSON |
| https://www.streetboardgame.com/watachan ・ /contact ・ /index.html | 301（/watachan は `/`、/contact は `/about?to=contact` へ。/contact は Worker が転送し `?analytics=exclude` を引き継ぐ・`src/worker/redirects.js` の `keepAnalyticsExclusion`） |
| https://www.streetboardgame.com/challenge/manage ・ /en/challenge/manage | 200・見出しが `private, no-store`（どの言語も保存しない。`/question-ops` も同じ。元の HTML が読めないときは空のページでなく 503） |
| https://www.streetboardgame.com/legal-history/ の下の改定前の規約 | 200・noindex・改定前の案内が入り、今の規約の CSS で表示（「.html」の有無どちらも Worker を通る・`wrangler.jsonc` の `run_worker_first`） |
| https://www.streetboardgame.com/assets/ogp-challenge-v4.jpg ・ /assets/ogp-challenge-en-v2.jpg | 200（SNS の共有の画像） |
| https://www.streetboardgame.com/pricing ・ /live-challenge ・ /creator-terms ・ /refund-policy | 410 |
| https://www.streetboardgame.com/no-such-page | 404・案内ページ |

まとめて見るとき（状態コードだけ）：

```sh
for p in / /challenge /challenge/library /challenge/library/easy-first-meeting /challenge-guide /about /product /terms /privacy /legal /guide/ /en/ /en/challenge /en/guide/ /es/ /fr/challenge /sitemap.xml /robots.txt /llms.txt /api/challenge/library /api/questions/catalog /challenge/manage /assets/ogp-challenge-v4.jpg /watachan /contact /index.html /pricing /live-challenge /creator-terms /refund-policy /no-such-page; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' "https://www.streetboardgame.com$p")" "$p"; sleep 2
done
```

画面はスマホ幅と PC 幅で、トップ → クイズを作る → 1問選ぶ、まで開いて崩れがないかを見る（作り終えて送る所までは進めない）。
`/question-ops` は Cloudflare Access の後ろなので、開けなくても異常ではない。

## 戻し方

おかしいと分かったら、原因を調べる前に**まず戻す**。

1. いちばん早い：Cloudflare のダッシュボード → Workers & Pages → `streetboardgame` → Deployments から、前の版を選んで Rollback。
2. コマンドで：

   ```sh
   npx wrangler deployments list
   npx wrangler rollback
   ```

   `wrangler rollback` は1つ前の版に戻す（版の ID を付けるとその版へ）。ログインが要る。
3. 戻したら、GitHub でもマージのコミットを revert する PR を作ってマージする（そのままだと次のマージで同じ物がまた出る）。
4. **D1 は戻らない**。コードを戻しても D1 に足した表や列は残る（足すだけの決まりなので、古いコードはそれを読まずに動く）。D1 の中身を戻す必要があるときは、本人に相談してから、控えの書き出しか D1 の Time Travel を使う。

## かかわる文書

- `docs/ARCHITECTURE.md`：今の作り（どのフォルダ・ファイルが何をするか）
- `docs/refactor/test-map.md`：作り直しの前のテストの地図と golden の扱い
- `DEPLOY_CLOUDFLARE.md`：Cloudflare の設定と、D1 の表ごとの説明
- `RESTORE_GUIDE.md`：全部をなくしたときの復元（Workers Builds が使えないときだけ手で出す）
