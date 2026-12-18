# Process log

How the work was done with AI (Claude Code), task by task. Kept short on purpose.

## 0. Planning
- Wrote CLAUDE.md first (stack, scope, conventions, working rules), so every AI session starts from the same constraints.
- Asked Claude for a proposal before any code: schema, folders, every route, pages, risks. Reviewed it and approved with the recommended defaults. Result: [PLAN.md](PLAN.md).

## 1. Scaffold + auth skeleton
**What was built:** Next 16.3.8 scaffold, Prisma 7 schema + initial migration, seed with 3 demo users, JWT cookie sessions, `proxy.ts`, login/logout API, login page, dashboard shell.

**Checked against current docs instead of training data:**
- Next 16 `proxy.ts` (read from the docs bundled in `node_modules/next/dist/docs`): Node runtime by default; meant only for optimistic checks.
- Prisma 7: `prisma-client` generator with explicit output, `prisma.config.ts`, driver adapter required, `.env` not auto-loaded.
- Neon driver: Node 22+ has a built-in WebSocket, so the `ws` package from the adapter README isn't needed.

**Risk spiked early:** server-side Markdown → TipTap JSON via `@tiptap/html/server`. Works. `<script>` and `<img onerror>` are dropped by the schema; tables flatten to text.

**Caught during review and verification:**
| Issue | Fix |
|---|---|
| `server-only` import, a dependency not on the approved list | Removed; not adding unlisted deps |
| Hand-typed bcrypt "dummy hash" for timing-safe login might not be a valid hash (which would defeat its purpose) | Compute a real hash lazily |
| Proxy redirecting `/login` → `/documents` loops forever for a valid token whose user was deleted | Moved that redirect into the login page, which checks the DB |
| `next build` failed: Prisma client created at import time needed `DATABASE_URL` | Lazy `getDb()` |
| `LayoutProps` missing in a clean typecheck | `typecheck` runs `next typegen` first |
| `npm audit`: critical advisories for Next 16.0.0–16.4.4 | **Open:** CLAUDE.md pins 16.3.x; upgrade needs approval |

**Verification:** typecheck, lint, 28 unit tests, production build, and a curl smoke test of the built app (redirects, 400s, logout cookie).

**Against Neon (after migrate + seed):**
- Wrong password and unknown email both return the same 401 message in about 80 ms each (the dummy-hash check works).
- A mixed-case email logs in; the cookie is HttpOnly.
- `/documents` renders the user's name; `/login` redirects a signed-in user; logout clears the session and `/documents` redirects again.
- Running the seed a second time leaves 3 users, 1 document, 2 shares (no duplicates).

## 2. Phase 1 checklist audit
Checked the existing code against a Phase 1 checklist before writing anything new, so working code wasn't rebuilt.

| Item | Status before | Action |
|---|---|---|
| Next 16 + TS strict + Tailwind + ESLint | Done | — |
| Prisma schema + migration on Neon (pooled `DATABASE_URL`, direct `DIRECT_URL`) | Done | — |
| Seed: `@demo.com` accounts, password `demo1234`, sample doc shared with Bob as EDITOR | Partial (different emails/password) | Moved demo accounts to `lib/demo-accounts.ts`, used by both seed and login page so they can't drift |
| jose session: create / read / destroy httpOnly cookie | Done (in `lib/auth/session.ts` + `lib/auth/token.ts`, the paths in the approved plan) | — |
| Login page lists demo accounts, login, logout | Done | — |
| `GET /api/auth/me` | Missing | Added, with 3 tests |
| `proxy.ts` redirects unauthenticated users | Done | — |
| `lib/errors.ts` typed errors + mapper | Done | — |
| `.env.example` placeholders only | **Failed**: real DB password and JWT secret had been pasted in (the file is committed by design) | Restored placeholders; confirmed nothing was committed or staged |
| `.gitignore` covers `.env` | Done (`.env*`, with `!.env.example`) | — |
