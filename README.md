# Content OS
Private-first, phone-friendly personal content management workspace for Scholars, Imperio Labs and Bright. Standalone Vercel-ready source, no build dependencies. Version 2 adds a guarded real text-model adapter. Local tools are usable without AI.
## Run locally
```sh
npm test
npm run build
npm run dev
```
Open http://127.0.0.1:8080. Local dev is intentionally loopback; production uses HTTPS with Secure cookies.
## Deploy on Vercel
Import a private GitHub repository in Vercel, framework Other, default root, build `npm run build`, output `public`; `vercel.json` supplies these settings. Vercel's Hobby plan is for non-commercial personal use; verify eligibility or use an already-authorized suitable plan for business content. Do not activate a paid plan or trial to run this project. Review https://vercel.com/pricing and https://vercel.com/docs/plans/hobby.
The shell is static and only stores content in your local browser. No server-side student records, social credentials or stored drafts exist. To migrate V1, export a JSON backup from the prior private Site and import on the new hostname. Keep the repository private; protect the deployed site with appropriate Vercel deployment protection where available. Static shell assets are not a true authentication boundary. The AI API requires an owner session regardless of frontend visibility.
## Enable Gemini AI (optional)
Only configure a separate, confirmed unbilled Google AI Studio project and a separate free Upstash Redis database; never reuse Scholars production secrets. In Vercel Settings → Environment Variables configure:
- CONTENT_OS_OWNER_KEY: generate a high-entropy secret with `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`; enter it only inside the app's Unlock dialog.
- CONTENT_OS_SESSION_SECRET: separately generate at least 32 random characters; keep server-side.
- GEMINI_API_KEY: dedicated unbilled project's key for Gemini 3.5 Flash-Lite.
- CONTENT_REDIS_REST_URL and CONTENT_REDIS_REST_TOKEN: dedicated free database endpoint and token.
- CONTENT_AI_DAILY_LIMIT: 8 (allowed 1–10).
- CONTENT_AI_FREE_TIER_CONFIRMED=1 only after confirming the provider project has no billing/prepay; CONTENT_AI_ENABLED=1 when ready.
Deploy with AI disabled until the above are set and confirmed. Configure secret values in the host, never Git. No automatic provider switch, grounding/search tools, or retry. UTC daily counter reserved atomically before inference; provider failure consumes one attempt, quota storage outage fails closed. Input and output bounded; model fixed; API requires a signed 12-hour HttpOnly Secure cookie and same-origin request. Owner-key rotation invalidates sessions. Paid tiers must never be enabled by this implementation. Provider plan changes are outside app control; set both flags to 0 if billing is enabled.
Google free-tier inputs may be used to improve its products, even with stateless interaction storage disabled. The UI asks before generation; use only public content and verified notes, never student records or credentials. See https://aistudio.google.com/docs/pricing and https://aistudio.google.com/docs/interactions-overview. No user prompts are logged by this source.
For scholarships, AI only proposes short hooks; authoritative eligibility, benefits, deadline and separate tracking links are produced by deterministic templates. All AI drafts require manual review before sharing. Model quality and factuality are not guaranteed.
## Qualification
25 automated tests pass: 14 workflow/model tests plus 11 security/AI adapter tests using synthetic HTTP responses only. No real provider calls or billing yet. V1 browser creation and mobile layout were tested previously; V2 provider access needs live qualification after secure configuration.
## Next
- Deploy standalone private project after plan and credentials are confirmed.
- Verify two short real AI drafts under free quota, including provider response format and remaining quota; never claim model availability from mocks.
- Add authenticated durable multi-device workspace and integrations separately. No social posting without an explicit user action.
