# 今の仕様（2026-12-04 時点・ここが正）

この資料の下の英語の本文は、同意の画面を出して「許可した人だけ」を数えていた最初の設計の記録（2026-11-05 に同意の画面は終了）。今の動きは次のとおりで、コードは `global-pv.js`・`src/analytics/pv-regions.js`・`src/analytics/pv-policy.js`、決まりは AGENTS.md の「計測・広告・配信」。

- 何を数えるか：Cloudflare Web Analytics（Cookie を使わない）で、公開ページ（34言語の一覧にあるページ）を開いた回数。同意の画面・バナー・ボタンは出さない（2026-11-05 本人）。
- いつから・どの国：日本からの接続は 2026-11-07 00:00（日本時間）から、日本以外と地域が分からない接続は 2026-11-22 00:00（日本時間）から（`PV_NOTICE_START_UTC`・`PV_ALL_REGIONS_START_UTC`）。それより前の海外の数は、同意した人だけの数なので、続けて比べない。
- 数えないもの：前に保存した拒否（`cf_pv=off` など）、`?analytics=exclude` と運営者の除外、GPC・Do Not Track、自動操作、端末の保存が使えないとき、クエリやハッシュの付いた住所（部屋の番号などを送らない）、秘密の値らしいものを含む住所・参照元、公開の一覧にないページ。
- 別のもの：Google Analytics 4 と Microsoft Clarity は日本からの接続だけ（`src/analytics/jp-ga4-policy.js` の GOOGLE_ANALYTICS_COUNTRIES）。Cloudflare の数と GA4 の数は足さない。
- 国ごとの法的な適否や、外部の事業者の側の設定は、このリポジトリだけでは確かめられない。

# 当時の記録（最初の設計・2026-11-05 に同意の方式は終了）

# Global page-view measurement

The optional Cloudflare collector is separate from the existing Japanese/English
GA4 and Clarity path. Do not remove the locale-review guard or change those tags
to expand global PV coverage. `analytics.js` is unchanged by this release.

All34 public languages offer the same explicit choice. No choice, refusal,
unreadable storage, GPC, DNT, `analytics=exclude`, the existing persistent opt-out,
automation, private/unknown routes and unsafe capability-bearing URLs suppress
the new tag. Refusals remain until changed; grants expire after180 days. The only
new browser record is the versioned choice and its timestamp, not a visitor ID.
The choice applies to Cloudflare only; the policy links to the existing opt-out
for all access analytics. Do not imply this is advertising or replay consent.

## Deployment and recovery

The Cloudflare account must be the personal account for `streetboardgame.com`.
Use the existing Web Analytics site, not a new paid product. Its RUM setting must
be **Enable with JS Snippet installation** so automatic injection cannot run
before consent. Never enable automatic global injection as a shortcut.

Prepare and verify the limited code/tree first. Change RUM to manual immediately
before the prepared normal main update; record the short measurement gap. If the
update does not execute, restore the previous **Enable, excluding visitor data in
the EU** setting. No game, review or database writes are required for this switch.

To revert after publication, keep automatic injection disabled/manual and restore
the prior code. This stops the new Cloudflare series while preserving the game.
Do not restore unconditional automatic collection after visitors may have saved a
refusal in the new flow. A repaired release must keep honouring those refusals.
Record the resulting measurement gap; never backfill it as zero traffic. No
database restoration, secret rotation or deletion is needed.

## Definition and limits

One PV is a public document load with affirmative Cloudflare consent, including
EU visitors who choose to permit measurement. `spa:false` is intentional:
answer selections, query/fragment/history changes and management transitions are
not additional PV. Existing public navigation uses real page loads. Do not
compare this series as if identical to the former automatically injected SPA
series, or count a game result as a new document view.

Cloudflare additionally receives performance aggregates and a per-page load ID.
The tested vendor payload excludes questions, answers, display names, URL query,
fragment, room identifier and management capability. Its script must not receive
custom event parameters or be coupled to user input. Prior opt-out must never be
cleared by a Cloudflare acceptance. Withdrawal saves refusal and reloads the page;
no next-document tag loads. Already-collected aggregates cannot be recalled.

The product's privacy statement and this implementation do not guarantee that a
third-party script can never change. Recheck the public vendor hash/payload after
updates. No cross-site identifier, fingerprint, new login or ad consent is added.

The manual vendor script posts to `https://cloudflareinsights.com/cdn-cgi/rum`.
Eligible public HTML therefore permits that exact HTTPS path in `connect-src`;
private/admin/API responses and all other CSP directives remain unchanged.
Keep the real response CSP in the intercepted vendor test: a fixture without CSP
cannot prove that a permitted page view will reach the collector. No test events
are sent to the live collector.

Public HTML is transformed with a per-response nonce. Strip template validators
and ignore conditional template headers on these routes, so an edge304 cannot
combine an old cached body with a new nonce/CSP. Static JS/CSS validation and
private/API responses retain their existing behavior.

Report Cloudflare aggregate PV/geography separately from GA4 PV and game KPIs,
with calendar dates, timezone, acquisition time and bot/consent exclusions. Never
add the two sources, substitute infrastructure requests for views or people, or
recover past uncollected visits by estimation. Rejection, blockers, JavaScript
disabled, network loss and provider aggregation/sampling mean coverage is not100%.

Cloudflare Web Analytics itself has no additional product fee. A small first-party
script and fixed per-language configuration are added; no D1 calls or new paid
services are added. Synthetic cached-script timing is not physical-device INP or
a hard guarantee of zero overhead or a cap on the account's other usage fees.

Official behavior references:

- https://developers.cloudflare.com/web-analytics/get-started/
- https://developers.cloudflare.com/web-analytics/get-started/web-analytics-spa/
- https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/
