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

## 3. Phase 2: document CRUD and editor
**Built:** document service + routes (list/create/get/rename/save/delete), dashboard at `/docs`, editor at `/docs/[id]` (inline title, TipTap toolbar with active states and shortcut hints, debounced autosave, view-only mode), 404 / 403 / error pages.

**Design choices:**
- Autosave is a plain TypeScript class (`lib/editor/autosaver.ts`), not React, so its guarantees are unit-tested with fake timers: debouncing, one save in flight at a time, retry after failure, stop on conflict.
- Rename doesn't touch `version`, so renaming can never conflict with your own autosave.
- One extension list (`lib/editor/extensions.ts`) is the schema for the editor, server validation, and (Phase 4) import.
- "← All documents" saves pending edits before navigating, since in-app navigation doesn't trigger `beforeunload`.

**Caught by tests:**
| Issue | Fix |
|---|---|
| ProseMirror `check()` doesn't validate attributes, so an `h6` got through | Explicit heading-level check |
| `POST /api/documents` with no body returned 400 (relied on a `Content-Length: 0` header) | `readJson(req, { allowEmpty: true })` reads the body text instead |

**Caught by the browser check:**
| Issue | Fix |
|---|---|
| Submitting the login form before hydration did a native GET, which would put the password in the URL | `method="post"` on the form |
| Save error read "connection.. Retry" | Trim the trailing period |

**Verification:** typecheck, lint, 82 tests, production build. API smoke test against Neon as all three users: list, create, save, stale save → 409, rename, blank title → 400, unsupported content → 400, persistence, stranger → 403, viewer edit → 403, editor delete → 403, missing → 404, no session → 401, owner delete → 204. Browser check on the built app: formatting via toolbar and shortcuts, active states, autosave status, title validation, Escape revert, Enter save, persistence after reload, simulated offline save → Retry, conflict banner → Reload, back link saves before leaving, viewer is read-only. Test documents were deleted afterwards.

**Known limitation:** the 403 page renders with HTTP status 200; Next 16's `forbidden()` (which sets a real 403) is still experimental. The API returns real 403s.

## 4. Phase 3: file import
**Built:** `lib/import-rules.ts` (limits and accepted types; small enough for the browser), `lib/import.ts` (pure conversions), `POST /api/documents/import` (Node runtime), and an "Import file" button with the supported types and the 4 MB limit shown under it.

**Checked before building:**
- `@tiptap/html/server` parses HTML with happy-dom with JavaScript, file, CSS and iframe loading turned off, so uploaded HTML can't run anything.
- mammoth drops underline unless mapped (`u => u`), so the mapping was added.

**Never trusting the client:** the server checks extension + MIME, then the bytes themselves: a `.docx` must start with the ZIP signature, and `.txt`/`.md` must be valid UTF-8 with no NUL bytes. A PNG renamed to `.txt` gets a 422. Oversized requests are rejected from `Content-Length` before the body is read. The converted result is validated with the same schema and size cap as an editor save, so every imported doc can be edited and saved.

**Tests:** a real `.docx` fixture built from Word XML (`tests/fixtures/build-docx.sh`) covering H1/H2/H4, bold, italic, underline, bullet and numbered lists; Markdown (including script/img stripping); txt (blank lines, CRLF, BOM, non-ASCII); every error path in the route.

**Caught:**
| Issue | Fix |
|---|---|
| The 1MB content cap meant a large-but-valid import could be created and then never saved again | Cap raised to 4MB (under Vercel's body limit) and imports are validated against it |
| My test expected a file named `.txt` to get a default title; it's a dotfile with no extension and is rejected earlier | Fixed the test, added a dotfile case |
| "Import a .txt, .md, .docx file." read awkwardly | "Use a .txt, .md or .docx file." |

**Verification:** typecheck, lint, tests, build. Against Neon with curl: .md/.txt/.docx import with formatting intact after reopening; PNG-as-.txt → 422, empty → 400, corrupt .docx → 422, 5MB → 413, .png → 415, no file → 400, no session → 401. In the browser: client-side rejections send no request; a valid .md opens in the editor. Test documents deleted afterwards.

## 5. Phase 4: sharing
**Audit first:** `lib/access.ts` already had `canView` / `canEdit` / `canManage` with the required rules. All document routes went through services that use it. One inline check was found and fixed: `DocumentCard` showed Delete based on `!sharedBy` instead of `canManage(role)`.

**Built:** `lib/services/shares.ts` (owner-only list/add/change role/revoke, reusing the document loader's access check), `GET/POST /api/documents/[id]/shares`, `PATCH/DELETE /api/documents/[id]/shares/[userId]`, a Share dialog (native `<dialog>`: focus trap, Escape, backdrop), and "Owner: … · Can edit / View only" for non-owners.

**Design choices:**
- Adding someone who already has access returns 409 `ALREADY_SHARED` with their current role; the dialog offers "Change to … instead" rather than silently changing it.
- Revocation and role changes need no session or cache work: access is read from the database on every request, so the next request reflects the change.
- "No account uses …" does reveal whether an email has an account. That's acceptable for a closed app with seeded users; a real product would send an invite instead.

**Tests:** an in-memory fake of the Prisma calls lets service tests run real sequences (share → Bob edits → downgrade → Bob's save is 403 and his role is VIEWER → revoke → 403 and gone from "Shared with me").

**Verification:** typecheck, lint, tests, build. Against Neon with curl as Alice and Bob: every success and error path above, including the immediate revoke and the downgrade. In the browser: all dialog flows (unknown email, self, invalid email, add, already shared → change instead, role dropdown, remove). The test document was deleted afterwards.

## 6. Phase 5: tests, audit and hardening fixes

**Tests:** full permission matrix, import fixtures (.md, .txt with CRLF, a .docx with an image), and service tests on mocked Prisma. `npm test` runs with an empty environment and no network access.

**Audit:** 20 findings ranked in [AUDIT.md](AUDIT.md). I picked which to fix (1–7, 9, 15; 18 came with 4); the rest are deferred with reasons there.

**Decisions while fixing:**
- **Zip bomb:** I don't trust the sizes the ZIP declares. Every entry is inflated with a hard `maxOutputLength`, so a forged header can't get past the guard (there's a test for this). The 20 MB / 10 MB limits come from measurements: mammoth needs about 1.2 GB of RAM for 10 MB of XML.
- **Env check:** done in `instrumentation.ts`, so `next build` still works without secrets.
- **Autosave failures:** split into "stop" (401/403/404/409: retrying can't work) and "error" (Retry only for network errors and 5xx). Once saving stops, the editor goes read-only so the text can still be copied but no new edits are lost.
- **Seeding:** the seed's welcome doc now has a fixed id. The first run against the existing database added one new "Welcome to Docs" next to the old renamed one, which has a random id. Later runs add nothing.

**Verification:** typecheck, lint, 173 tests, production build. Against Neon via `next start`:
- security headers present
- 403 status on the no-access page
- bomb import → 413 in 50 ms
- NUL in a title or content saves cleanly
- the build script skips migrations outside production, and stops a production build with missing env vars

In the browser:
- the "session expired" banner (after logging out mid-edit)
- the "no access" banner (after revoking Bob mid-edit)
- the dashboard error page (database unreachable)

## 7. Phase 6: deployment readiness

- **Audit #10 fixed:** the runtime now uses Neon's HTTP driver, so serverless functions hold no connections that can go stale between invocations. HTTP mode can't run transactions, and one call needed one (`addShare`, which created a share and read the user back in one statement), so it now builds the result from the user it already loaded. The driver also reports duplicate keys as Postgres `23505`, not Prisma's `P2002`, so the race check accepts both (tested). Every service call was run against Neon in this mode, including a 3.99 MB save.
- **`vercel.json`** sets the build command explicitly, so the production-only migration step can't be skipped by Vercel's default `next build`.
- **Checked and unchanged:**
  - The upload cap is 4 MiB. The route rejects requests over 4 MiB + 64 KiB, under Vercel's 4.5 MB limit.
  - `.env.example` lists exactly the three variables the code reads, as placeholders.
  - `.env` is gitignored and was never committed.
