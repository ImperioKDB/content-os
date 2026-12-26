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
