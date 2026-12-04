# Streetboardgame current scope

Streetboardgame hosts “わたし理解度診断” (English name: Know Me Quiz).

## Public game mode

- `/challenge`: create 1–10 questions, register the creator’s answers, and share a join URL (up to 50 players).
- LIVE (`/live-challenge`) ended on 2026-10-23 and its code and tables were removed on 2026-11-15; old LIVE URLs answer 410. Payments (Stripe) were removed too.

The game uses `prototype_common_data.js` and the approved question catalog (`question_catalog` in D1).
Retired game URLs and `/api/remote/*` return `404`.

## Operations

- `/question-ops`: review, edit, approve, disable, sort, and compare questions. It and `/api/questions/admin/*` (including the sign-in endpoint `/api/questions/admin/session`) sit behind Cloudflare Access, then a token plus TOTP (secrets `LIVE_ADMIN_TOKEN`, `LIVE_ADMIN_TOTP_SECRET`, `LIVE_ADMIN_SESSION_SECRET`; historical names).
- D1 binding: `REMOTE_DB`. Operational events (errors, CSP reports) go to Workers Logs.
- New screens are built in React (`prototype_app.jsx`); see README “画面の作り方の方針”.

## Delivery

- Repository: `chiakijam-design/streetboardgame-site`
- Worker: `streetboardgame` (Workers Builds deploys `main`)
- Worker のコード：入口は `_worker.js`、役目ごとの処理は `src/worker/`（`security-headers.js`・`scheduled.js`・`page-meta.js`・`info-pages.js`・`not-found.js`・`static-assets.js`・`redirects.js`・`api-routes.js`・`content-pages.js`・`legal-pages.js`・`ops-page.js`・`info-page-route.js`・`locale-pages.js`・`challenge-pages.js`。`_worker.js` は入口と段の順番だけ）
- Production: `https://www.streetboardgame.com`
