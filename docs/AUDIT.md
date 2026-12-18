# Hardening audit (Phase 5)

Written in Phase 5, then partly fixed: see [Fix status](#fix-status) at the end. In the table, **Verified** means reproduced against the running app or measured locally; **code review** means read from the code; **unverified** means a risk to check on the real deployment.

## Summary
- **Permission gaps: none found.** Every protected API route calls `requireSession()` and every protected page calls `requireUser()`. All document and share rules go through `lib/access.ts`.
- **Internal details leaking to the client: none found.** Every unexpected error (Prisma, missing env var, crash) returns the generic `INTERNAL_ERROR` 500. Verified for the NUL-byte and missing-`JWT_SECRET` cases below.
- The serious problems are **resource exhaustion in import** and **deployment configuration**.

## Ranked findings

| # | Severity | Finding | Evidence | Suggested fix |
|---|---|---|---|---|
| 1 | **Critical** | **Zip bomb in .docx import crashes the server.** The 4 MB limit applies to the compressed upload. A 200 KB .docx holding 60 MB of XML made Node use 4.5 GB and die with "JavaScript heap out of memory" after 21 s. On Vercel that kills the function. The demo password is public, so anyone can do it. | Verified locally | Before mammoth runs, read the ZIP's central directory and reject if total uncompressed size (or `word/document.xml`) exceeds ~20 MB. |
| 2 | **Critical** | **Next.js 16.3.8 has published critical advisories**, including unauthenticated RCE in the image optimizer with SVGs and DoS via Server Actions. Most need features the app doesn't use, but `/_next/image` is enabled by default. | `npm audit` | Patch upgrade to 16.5.3 (the project's stack notes pinned 16.3.x, so this needed approval). Optionally also `images: { unoptimized: true }`. |
| 3 | **High** | **Missing or short `JWT_SECRET` takes the whole site down,** including `/login`, with an unexplained 500, because `proxy.ts` needs it on every page. | Verified | Check required env vars in `vercel-build` (or `next.config`) so the deploy fails with a clear message instead of a broken site. |
| 4 | **High** | **`vercel-build` migrates and seeds whatever database the deployment points at, Preview deployments included.** A preview branch would run its migrations against production data. Seeding also resets the demo passwords on every deploy. | Code review | Run `migrate deploy` + seed only when `VERCEL_ENV=production`, or give previews their own Neon branch. |
| 5 | Medium | **NUL characters in a title or document text cause a 500.** Postgres rejects `\u0000`, and zod lets it through. The client gets a generic error, but it's an unhandled validation gap any editor can hit. | Verified | Reject or strip `\u0000` (and other control characters in titles) in `titleSchema` / `tiptapDocSchema`. |
| 6 | Medium | **Session expiry mid-edit leaves the editor stuck.** After the 7-day token expires, autosave gets 401 and shows "Couldn't save: You need to sign in. Retry" forever. Retry can never succeed and there's no way to sign in without leaving the page. Same loop for a 403 (access revoked) or a 404 (doc deleted). | Code review | Treat 401/403/404 as terminal in the autosaver: stop retrying and show a specific message with "Sign in again" or "Back to documents". |
| 7 | Medium | **No error boundary for the dashboard or the app** (`app/docs/error.tsx`, `app/error.tsx`, `app/global-error.tsx` don't exist). A database hiccup on `/docs` shows Next's default error screen. | Verified (files absent) | Add `app/error.tsx` and `app/global-error.tsx` using the existing `MessagePage`. |
| 8 | Medium | **No rate limiting on login.** Low risk for the demo (the passwords are public), but real accounts could be brute-forced. | Code review | Per-IP and per-email attempt limit (e.g. Upstash or a small Postgres table). |
| 9 | Medium | **No security headers.** No CSP, `frame-ancestors`/`X-Frame-Options`, `nosniff` or `Referrer-Policy`. The app can be framed, so a clickjacking page could trick an owner into clicking "Remove" or "Delete". | Code review | Add `headers()` in `next.config.ts`; at minimum `frame-ancestors 'none'` and `nosniff`. |
| 10 | Medium | **Neon WebSocket pool on Vercel serverless.** The driver keeps WebSocket connections that a frozen or recycled function may drop, which could cause occasional "connection terminated" errors. | Unverified | Watch logs after deploy. If it happens, switch the adapter to Neon's HTTP mode (the app uses no interactive transactions). |
| 11 | Low | **`DIRECT_URL` silently falls back to the pooled URL** for migrations, which may fail or hang through Neon's PgBouncer. | Code review | Fail the migration if `DIRECT_URL` isn't set. |
| 12 | Low | **Account enumeration through sharing.** "No account uses x@…" tells a signed-in owner whether an email exists. | Code review | Acceptable for a closed demo; a real product would send an invite instead. |
| 13 | Low | **Stateless sessions can't be revoked.** Logout only clears the cookie, so a stolen token works for 7 days. A deleted user's token makes `POST /api/documents` fail with a foreign-key 500 instead of a 401. | Code review | Session table or token version on `User`; have `requireSession` confirm the user exists. |
| 14 | Low | **Control characters from filenames end up in titles** (e.g. `\x01` in an uploaded filename). | Verified | Same fix as #5. |
| 15 | Low | **The 403 page returns HTTP 200.** The message is correct; only the status code is wrong. Next's `forbidden()` is still experimental. | Verified (Phase 2) | Accept, or enable `experimental.authInterrupts`. |
| 16 | Low | **CSRF relies only on `SameSite=Lax`.** Fine for modern browsers; there's no Origin check as a backstop. | Code review | Reject mutating requests whose `Origin` isn't the app's own. |
| 17 | Low | **Prisma error logs can include document content** (query arguments), putting user data in Vercel logs. | Code review | Log `err.code` and the route, not the whole error. |
| 18 | Low | **The seed finds the welcome doc by title,** so renaming it (as happened during testing) creates a duplicate on the next deploy. | Code review | Seed with a fixed ID, or skip when Alice already has any document. |
| 19 | Low | **Dashboard lists have no pagination.** | Code review | Fine at demo scale; add `take`/cursor later. |
| 20 | Low | **`prisma` CLI → `effect` ReDoS (high in `npm audit`)**, but it only runs at build and migrate time, never on a request. | `npm audit` | Wait for an upstream fix; the only offered fix downgrades to Prisma 6. |

## Recommended order if time is short
1 → 2 → 3 → 5 → 6 → 7. These cover the verified crash, the known CVEs, the deploy footgun, the one unhandled-input 500, and the two error states a reviewer is most likely to hit.

## Fix status

Fixed after the audit; each fix has tests or was checked against the running app.

| # | Status | Note |
|---|---|---|
| 1 | **Fixed** | `lib/docx-guard.ts` inflates each ZIP entry with a hard output cap (20 MB total, 10 MB `document.xml`) before mammoth runs, and converted HTML is capped at 5M chars. `bomb.docx` (104 KB → 30 MB) now gets a 413 in ~50 ms. |
| 2 | **Fixed** | Next.js 16.5.3, pinned `~16.5.3`; the stack notes now say 16.5.x. Tests, build and route table unchanged. |
| 3 | **Fixed** | `instrumentation.ts` checks `DATABASE_URL`, `DIRECT_URL` and `JWT_SECRET` at startup and logs every missing one by name. Production builds run the same check before migrating. |
| 4 | **Fixed** | `scripts/vercel-build.sh`: generate and build always, `migrate deploy` only when `VERCEL_ENV=production`, never seed. The seed is a manual command (README). |
| 5 | **Fixed** | `titleSchema` and `tiptapDocSchema` strip `\u0000` (every string in the content tree) before validating. |
| 6 | **Fixed** | 401 → "Session expired, log in again" (link to /login); 403/404 → "You no longer have access…" (link to /docs). Autosave stops and the editor locks; Retry is shown only for network errors and 5xx. |
| 7 | **Fixed** | Added `app/error.tsx`, `app/docs/error.tsx` and `app/global-error.tsx`. They show no error details and use Next 16.5's `retry()`, which re-fetches; `reset()` only re-rendered. |
| 8 | Deferred | Demo passwords are public anyway; real rate limiting needs a shared store (new table or dependency). |
| 9 | **Fixed** | `next.config.ts` sends `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on every route. |
| 10 | **Fixed** (Phase 6) | The app now uses Neon's HTTP driver (`PrismaNeonHttp`), which keeps no connections. `addShare` no longer needs a transaction, and the duplicate-share check accepts the HTTP driver's `23505`. Every service call was checked against Neon. |
| 11 | Deferred | Mostly covered by #3: production builds now fail before migrating if `DIRECT_URL` is missing. The fallback stays for local use. |
| 12 | Deferred | Acceptable for a closed demo with seeded users; a real product would send invites. |
| 13 | Deferred | Needs a session table or token version; too large for the timebox. |
| 14 | Deferred | NUL, the only character that broke saving, is now stripped from filename titles too. Other control characters are stored and displayed harmlessly. |
| 15 | **Fixed** | `forbidden()` plus `app/docs/[id]/forbidden.tsx` (needs `experimental.authInterrupts`). The page now returns HTTP 403. |
| 16 | Deferred | `SameSite=Lax` already blocks cross-site POSTs in current browsers; an Origin check is only a backstop. |
| 17 | Deferred | Logs are visible only to the project owner; not selected for this round. |
| 18 | **Fixed** (by #4) | The welcome doc has a fixed id and shares are upserted, so reruns create nothing. |
| 19 | Deferred | Not needed at demo scale. |
| 20 | Deferred | The only offered fix downgrades Prisma, and the CLI never runs on a request. |
