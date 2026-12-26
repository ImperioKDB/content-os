# Content OS — Cloudflare deployment

The `cloudflare` branch holds the Cloudflare version while `main` remains the
Vercel backup. The visible studio and browser-local storage format are
unchanged. Export a backup in Settings on the old origin and import it on the
new origin; browser storage cannot cross origins automatically.

## Current deployment

- Worker: `content-os` at https://content-os.kingbrite123.workers.dev/
- Workers Free confirmed by owner 2026-12-26. No paid plan, Cron, queue, custom
  domain, Google API key, Upstash, or Scholars database.
- Static assets are served directly. Only API paths invoke the Worker.
- Model: `@cf/google/gemma-4-26b-a4b-it` with verified structured-output schema,
  thinking disabled, at most 7,200 prompt bytes and 1,400 completion tokens.
- One SQLite Durable Object maintains an owner hash, fixed daily quota and
  one-time synthetic canary reservations; no posts, notes or provider outputs
  are stored by the backend. Eight attempts per UTC day, errors count,
  atomic reservations, no retries or model fallback. Public API requests
  still use the shared Workers allowance.
- One-time claim link is sent privately; choose a strong unique passphrase and
  save it privately. Session cookie expires after 12 hours. Claim is possible
  only once. The session secret and hashes are Cloudflare secrets; never
  commit or print them. An expired, unused setup link requires rotating the
  claim hash and expiry on this Worker only. A claimed/lost passphrase needs
  explicit owner-authorized recovery; do not delete the quota object casually.
- Cloudflare Worker deployed on 2026-12-26, deployment ID
  `88ecef3b7b9b48f0a80ec0094c2b5211`; smoke checked static bytes, disabled
  unauthenticated generation (401), session setup-required state, and two
  live synthetic model calls (HTTP 200 each, remaining quota 6).
  The second test preserved scholarship facts and separated referral links.
- Real output is a **draft**; owner must review accuracy, especially claims
  and eligibility. No publishing actions or real student records were tested.

## Verification

Standard checks: `npm test` and `npm run build`.
Node 24 and a current workerd-compatible Miniflare are recommended for native
tests; optional tools are not production dependencies.

```sh
npm install --no-save --package-lock=false miniflare@4.20260730.0 esbuild
node cloudflare/runtime-test.mjs
```

Runtime test uses a mocked inference binding and actual local SQLite DO,
claims, cookie auth, same-origin checks, fixed canary reservations,
concurrent hard quota and logout. Production deployed compatibility date is
2026-12-26; this local runtime supports 2026-08-06. The hosted canaries
qualified the deployed runtime.

## Release procedure

Bundle the worker with esbuild:
```sh
npx esbuild cloudflare/worker.mjs --bundle --format=esm --platform=neutral --external:node:* --external:cloudflare:* --outfile=worker.js
```

Use Cloudflare's Workers API static asset upload session, then upload missing
hashes and provide the completion JWT in multipart Worker script metadata.
`deployment.template.json` documents the exact metadata structure; substitute
secrets only via authorized operator session, keep them server-side, and never
commit a populated copy. Preserve existing DO namespaces and secret bindings on
updates; the v1 migration is **first deployment only**. Inspect current
version and use current asset manifest. Never redeploy another Worker.

## Self-service recovery (V4)
- Existing owners can enroll from Settings → Manage recovery using their
  current passphrase. Generate a 256-bit random code in the browser, save it
  privately, check the confirmation box, then activate. Only a keyed hash is
  stored; no plaintext code, passphrase or reset link is stored in the app.
- Forgot passphrase opens the recovery page without closing the composer.
  Enter the saved code and a different passphrase, generate and save a
  replacement code, then reset. Credential and recovery hash replacement are
  atomic. Older codes and sessions stop working, and daily AI usage is not
  reset. Recovery is possible only after enrollment; if both credentials are
  lost, contact the authorized operator.
- Failed credential attempts are limited per hashed network scope and
  15-minute UTC window; password login and enrollment share a guard. Recovery
  has an independent guard. Recovery does not invoke Workers AI or send email.
- Adds only two tables inside the existing SQLite object via CREATE TABLE IF
  NOT EXISTS; no Durable Object migration, namespace or binding changes.
  Existing owner hash, quota, canaries and local drafts are preserved.
  **Do not roll back to the older authentication code after recovery is
  activated:** it does not bind cookies to the recovery generation. Fix
  forward with credential-generation validation intact.
- Browser test uses native local workerd/SQLite, mocked AI, a synthetic
  password/code and a real Chromium session. No live account writes.
  Run `CHROMIUM_PATH=/path/to/chromium node cloudflare/browser-test.mjs`
  with optional Playwright dependency installed alongside Miniflare/esbuild.

V4 live Worker version: `b8bd0cd2-a401-4c27-bd21-a37e66d18530`, 100% traffic; production verified configured owner, all 12 asset bytes and MIME types, CSP, cross-origin denial, unchanged namespace and bindings, and no schedules. Asset upload parts must use the actual MIME (JavaScript, HTML, CSS, fonts or text); verify decoded response content types as well as bytes. No production credential change or AI call was made.

## V5 — Facebook Page publishing and connected insights
First working native integration; no cron, new Worker, R2, paid API service,
ad actions or other Scholars infrastructure. Meta schedules approved text/link
posts directly through Graph API v27.0. The app does not automate personal
Facebook profiles or existing WhatsApp groups. Instagram and other platforms
are not represented as connected.

- Official references (checked Dec 26, 2026):
  https://developers.facebook.com/documentation/pages-api/posts
  https://developers.facebook.com/docs/graph-api/reference/page/feed/
  https://developers.facebook.com/docs/graph-api/reference/insights
  https://developers.facebook.com/docs/graph-api/guides/explorer/
  https://developers.facebook.com/documentation/instagram-platform/content-publishing
  https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/
- Owner connects a Page access token for an owned/managed Page using the
  authenticated Publishing screen; no secrets through chat, source control
  or browser-local storage. Meta validates Page identity before saving; the
  connection is not proof of all publishing and analytics permissions. Tokens
  are encrypted with AES-256-GCM and per-record associated data using a
  domain-separated key derived from the existing protected session secret.
  Reconnection rotates stored token; disconnect deletes it and cached
  analytics, but **does not cancel native Facebook-scheduled posts**.
- Page publishing requires appropriate Meta app registration/access and
  CREATE_CONTENT task; read_insights and the Page read permissions qualify
  analytics. App Review may be required for advanced access. The integration
  cannot create a Meta developer app or promise Page permission approval.
- Selected approved draft, exact Page, time and explicit confirmation required
  in UI; server validates brand, destination and content and independently
  reserves one unique record per brand/draft before calling Meta. Native
  scheduling range guarded to 11 minutes–29 days. Max ten submission attempts
  daily; duplicate, concurrent and uncertain results cannot retry the same
  draft. User must verify any uncertain delivery in Business Suite. No live
  publishing tests without owner choosing and confirming actual content.
- A returned Post ID is accepted only, and verified publication state is
  read back separately. Exact schedule time is checked; status is refreshed
  when Publishing opens or when Refresh status is pressed. Native scheduled
  posts can be managed/cancelled in Meta Business Suite. Published jobs with a
  matching caption fingerprint and Meta-created date mark the corresponding
  approved local Facebook draft as posted. Other local manual metrics remain
  separate.
- Connected insights automatically load the latest five published Page posts
  (including posts outside Content OS) and lifetime views/unique viewers,
  reactions, comment and share counts where authorized. Null and unavailable
  are represented as em dashes, not zero. 15-minute shared cache; stale cache
  labeled if provider unavailable. No automated sign-up attribution or claimed
  causal correlation. No polling or cron. Data is protected by owner session.
- Adds only social_account, social_job, social_analytics tables and an index
  via CREATE IF NOT EXISTS in the existing SQLite DO. No change to
  credentials, recovery, current AI daily limit or namespace.
- `CHROMIUM_PATH=/path/to/chromium node cloudflare/social-test.mjs` runs
  native local workerd/SQLite against an entirely synthetic Graph responder,
  with real browser UI flow, duplicate/concurrency, failure, missing metric,
  expiration/permission and cap scenarios. No real Meta credentials, pages,
  posts, ads or API calls used during automated qualification.

V5 live version: `7dba2783-6ffb-4636-80e7-a781721c3c7a`, 100% of traffic; 14 asset bytes and MIME types, CSP, original namespace/configuration, unauthenticated and cross-origin rejection confirmed. No real social account connected by operator and no post or live Meta API test sent. Real qualification requires Bright to connect his own Page through the protected Publishing UI.
