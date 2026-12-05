# Cloudflare Deploy Notes

This site is designed to deploy as static assets with Cloudflare Workers routing.

## Expected Production Setup

- Project name: `streetboardgame`
- Domain: `www.streetboardgame.com` (canonical; `streetboardgame.com` redirects to it with 301)
- Worker URL noted in the backup: `streetboardgame.chiaki-jam.workers.dev`
- Source repository target: `chiakijam-design/streetboardgame-site`

## Files Cloudflare Needs

- `index.html`
- `404.html`
- `assets/`
- `_headers`
- `_redirects`
- `_worker.js`（入口。役目ごとの処理は `src/worker/` などの `src/` の下にあり、Workers Builds が1つに束ねる。`src/` は `.assetsignore` で静的ファイルとしては配らない）
- `wrangler.jsonc`

Do not ignore `wrangler.jsonc`; it contains the `ASSETS` binding and Worker entry point.

「みんなに挑戦してもらう」はゲーム用D1の`REMOTE_DB`を使用する。デプロイ前に`migrations/0010_challenge_rooms.sql`、`migrations/0011_challenge_ranking_library.sql`、`migrations/0018_challenge_board_comments.sql`を番号順に適用する。挑戦者上限は画面表示だけでなくD1への条件付きINSERTでも50人に固定され、クイズと参加情報は作成から30日後にCronで削除される。0011は理解度ボード掲載同意日時と匿名のお題別プレイ回数、0018は利用者が定型候補から選んだ理解度ボードコメントを追加する。その後に足した移行も番号順に適用する：`migrations/0027_play_daily_counts.sql`・`migrations/0028_play_daily_actions.sql`（日ごとの遊んだ数）、`migrations/0029_challenge_auto_board.sql`（理解度ボードの自動掲載）、`migrations/0030_wata_cost_budgets.sql`（費用の見張り）、`migrations/0031_play_daily_share_actions.sql`・`migrations/0035_play_daily_share_funnel.sql`（シェアの数）、`migrations/0032_contact_messages.sql`（お問い合わせ）、`migrations/0036_challenge_first_completed.sql`（参加者が初めて答え終えた時刻。「みんなの答え」の3人のまとまりの順番に使う・2026-12-05）。これらの表を読み書きする文（SQL）は、表ごとに `src/db/` のファイルに置いている（2026-12-04 作り直し W3）。

LIVE版は2026-10-23に終了し、2026-11-15にコードと本番D1の表を削除した（`migrations/0033_remove_live.sql`、購入用D1は `migrations-purchases/0007_remove_live.sql` と同じ内容を運営者が画面で適用済み）。旧URLは410を返す。Durable Object の2クラスは空の代役（`src/retired/durable-objects.js`）として残している。



## Contact Form

- `POST /api/contact` stores every message in `REMOTE_DB` (`contact_messages`) first, then mails the operator through Resend. Apply `migrations/0032_contact_messages.sql` before deploying.
- It accepts this site (same origin) and `https://webpersonalitytest.com` / `https://www.webpersonalitytest.com` (CORS preflight). Other origins get 403.
- Worker secrets: `RESEND_API_KEY` (sending access for `notify.streetboardgame.com`) and `CONTACT_NOTIFY_TO` (operator address). Never write the address in this public repository.
- A filled hidden field or a send within 3 seconds is stored as `bot` without mail. Each sender may send 5 messages per hour (HMAC-keyed hashes in `rate_limits`, see `src/security/sender-key.js`; no raw IP). Mail stops at 80 per day; later messages are still stored (`skipped_limit`).
- Cron deletes contact messages 12 months after receipt.

## Question Catalog and Moderation

- Apply `migrations/0012_question_catalog_moderation.sql` to `REMOTE_DB` before deployment.
- Apply `migrations/0013_question_safety_reports.sql` to `REMOTE_DB` before deploying automatic safety flags and question reporting.
- Apply `migrations/0014_unify_question_catalog.sql` to `REMOTE_DB` to normalize every approved question and clear the retired audience flags (historical; already applied).
- Apply `migrations/0016_restore_common_question_overrides.sql` to `REMOTE_DB` after `0015` to restore the adopted/disabled decisions for questions moved into the common library without restoring retired game modes.
- Apply `migrations/0017_consolidate_legacy_question_ids.sql` to `REMOTE_DB` if old `FQ`/`FAM`/`LOVE` catalog IDs remain. It keeps the newest status/edit for duplicate IDs and converts them to the common `Q` ID namespace.
- Library candidates keep the language of the screen they were written on (`source_mode` is `challenge`, `challenge-en` or `challenge-<locale>`). An approved candidate gets the ID prefix `CUS`, `CUSEN` or `CUSX_<locale>_` and is offered only on that language's screens (other languages also get the English ones). The rules are in `src/questions/question-language.js` (2026-12-05).
- `/question-ops` signs in through `/api/questions/admin/session` (token + TOTP, `src/admin/`). The page and every `/api/questions/admin/*` API sit behind Cloudflare Access.
- `migrations/0034_question_quality_20261115.sql` is a data fix (duplicates hidden, unclear titles reworded); its change list is `docs/records/question-quality-20261115.md`.
- Do not expose `LIVE_ADMIN_TOKEN` or the TOTP secret in static assets or browser code.
- The "このクイズを友達や他の人も使えるようにする" checkbox is ON by default (owner decision, confirmed 2026-11-15). While it stays ON, questions from a quiz taken over with "次は私が出題する" that are not in the question library are sent to `/question-ops` as library candidates; creators can turn it off and still create the quiz. The screen states that it starts ON. Questions the creator writes or edits have their own per-question checkbox, OFF by default, and are sent only when it is ticked (`submissionEligibleCards` in `src/questions/personal-library.js`). The screen text is `src/i18n/question-consent-copy.js` (2026-12-05).
- Configure all three Worker secrets before using the moderation page: `LIVE_ADMIN_TOKEN`,
  `LIVE_ADMIN_TOTP_SECRET`, and `LIVE_ADMIN_SESSION_SECRET`. Each secret must meet the
  validation in `src/admin/auth.js`; production fails closed with HTTP 503 when they are absent.
- `/question-ops` is intentionally unlinked, `noindex`, and `no-store`, but the URL itself is not
  treated as a security boundary. The signed two-factor session protects every read and
  write API. Cloudflare Access (operator email) is the outer gate.
- 管理セッションの期限は、ふつうは15分、ログインの画面で「このパソコンでは14日間、再認証を省略する」を選んだ端末は14日間（`src/admin/auth.js`）。共用の端末では印を外し、使い終わったら「この端末の認証を解除」を押す。全部の端末のセッションを止めるときは `LIVE_ADMIN_SESSION_SECRET` を交換する（2026-12-04）。

## Manual GitHub Flow

1. Commit changes in this folder.
2. Push to `chiakijam-design/streetboardgame-site`.
3. Wait for Workers Builds (`streetboardgame`) to deploy `main`.
4. Verify `https://www.streetboardgame.com/` (the page list is in `docs/RELEASE.md`).
5. Confirm Workers & Pages > `streetboardgame` > Observability is enabled and Invocation Logs remain disabled to avoid storing capability URLs.

## Manual Cloudflare Checks

Check these after a deployment:

- `/` loads the top screen.
- `/challenge-guide` opens the how-to-play page.
- `/about?to=contact` opens About and scrolls to the contact form.
- `/watachan` redirects to `/`.
- `/contact` redirects to `/about?to=contact` (the Worker does this, not `_redirects`, so `?analytics=exclude` is carried over; `src/worker/redirects.js` `keepAnalyticsExclusion`, 2026-12-05).
- Archived legal pages (the `legal-history/` folder, with or without the .html ending) go through the Worker (`run_worker_first`), which adds the archive notice and swaps the removed stylesheet for the current legal CSS (`src/generated/build-styles.js`, 2026-12-05).
- `/challenge/manage` (every locale) and `/question-ops` fetch their template without conditional headers and are never cached; when a template cannot be read the Worker answers 503 instead of an empty or error page (2026-12-05).
- `assets/ogp-challenge-v4.jpg` (and `assets/ogp-challenge-en-v2.jpg` for English) is reachable for SNS previews.
- `/live-challenge`, `/pricing`, `/refund-policy` and `/creator-terms` answer 410.

## Wrangler Preview

If Wrangler is installed:

```powershell
npx wrangler dev
```

If this asks to install dependencies, approve only after confirming you want local Cloudflare preview support on this machine.
