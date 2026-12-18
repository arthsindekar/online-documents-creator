# Architecture

## Stack and why

| Choice | Why |
|---|---|
| **Next.js 16 App Router, Route Handlers** (no Server Actions) | One codebase and one Vercel deploy for UI and API. Same origin, so the session cookie just works and there's no CORS. Pages and API routes call the same services, so the access rules live in one place. Plain HTTP routes are easy to test and to call with curl. |
| **TipTap (ProseMirror), stored as TipTap JSON** | The JSON is the editor's own document model, so formatting round-trips exactly. Storing HTML would need sanitizing and re-parsing on every load. The server validates saved JSON against the same schema the editor uses. Imports are converted with the same extension list, so stored content always loads. |
| **Postgres on Neon** (not SQLite) | Vercel's filesystem is ephemeral, so a SQLite file wouldn't survive between function instances or deploys. Neon is serverless Postgres with a free tier. |
| **Prisma 7 + Neon HTTP driver** | Typed queries and migrations. At runtime every query is one stateless HTTPS request, so a serverless function never holds a connection that can go stale. Migrations use the direct (non-pooled) URL. |
| **Custom session: JWT (jose) in an httpOnly cookie, bcryptjs** | Seeded accounts only; no signup or OAuth (out of scope). A 7-day HS256 token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). |
| **zod, Vitest** | Every API input is validated with zod. The tests need no database or network. |

## Data model

```
User           id, email (unique, lowercased), name, passwordHash
Document       id, title, content (TipTap JSON), version, ownerId → User, createdAt, updatedAt
DocumentShare  documentId → Document, userId → User, role VIEWER | EDITOR
               unique (documentId, userId); cascades from both sides
```

The owner never has a share row: ownership comes from `ownerId` alone. `version` is bumped on every content save (see Concurrency).

## Request flow

```
Browser ─▶ proxy.ts (pages only: no valid session cookie → redirect to /login)
        ─▶ app/api/**/route.ts   parse JSON / form → zod → requireSession()
        ─▶ lib/services/*.ts     business logic, takes userId explicitly
             └─ loadForUser() → lib/access.ts (getRole / canView / canEdit / canManage)
        ─▶ Prisma → Neon
errors: typed AppError (400/401/403/404/409/413/415/422) → toErrorResponse()
        → { error: { code, message, fields? } }; anything unexpected → generic 500
```

Pages are server components. They call the same services directly with `requireUser()`, so pages and API share one access path.

## Access model (`lib/access.ts`, the only place rules live)

| Role | View | Edit | Share / delete |
|---|---|---|---|
| Owner | ✓ | ✓ | ✓ |
| Editor | ✓ | ✓ | |
| Viewer | ✓ | | |
| None | 403 | 403 | 403 |

- A document that doesn't exist returns 404.
- Access is checked against the database on every request, so a revoked user loses access on their next request.
- A Viewer's editor is read-only, and the API also rejects their saves.

## Concurrency and saving

- **Autosave:** about 1 s after you stop typing, with at most one save in flight.
- **Content saves are compare-and-swap:** each save sends the `version` it was based on. If someone else saved first, the server returns **409** and the editor shows a conflict banner instead of silently overwriting.
- **Titles save separately** and are last-write-wins.
- **When saving can't succeed,** autosave stops and says why: an expired session (401), lost access (403/404) or a conflict (409). Retry is offered only for network errors and 5xx.

## What I prioritized

1. **Correct permissions:** one access module and a full test matrix.
2. **No silent data loss:** version checks, content validated before storage, a warning on leaving with unsaved changes.
3. **Robust imports:** strict type, size and encoding checks, and a zip-bomb guard.
4. **Clear error states:** distinct 403, 404 and conflict screens, and specific import errors.
5. **A deploy reviewers can use for free:** seeded accounts listed on the login page.

## Deliberate cuts

| Cut | Why |
|---|---|
| Real-time co-editing | Needs a CRDT (e.g. Yjs) and a persistent socket server, which Vercel functions don't provide. Conflict detection prevents lost writes at a fraction of the cost. |
| Comments | A separate feature (anchoring, threads, permissions) with no bearing on the core flows. |
| Version history | Needs a snapshot table, retention rules and a restore UI. Out of scope for the timebox. |
| Images in imports | Need blob storage. Inline base64 would blow the 4 MB document limit. The surrounding text still imports. |
| Signup, password reset, OAuth, email | Out of scope per the brief. Seeded accounts cover review. |

## Security audit: fixed vs deferred

Full table with evidence: [docs/AUDIT.md](docs/AUDIT.md).

**Fixed:**
- **.docx bombs:** decompression-bomb guard plus an output cap; a 104 KB bomb is rejected in about 50 ms.
- **Next.js:** upgraded to 16.5.3 for security advisories.
- **Env vars:** validated at startup and before production migrations.
- **Deploys:** migrations run on production only; the seed is manual and idempotent.
- **NUL characters:** stripped from titles and content.
- **Autosave:** clear 401 and 403/404 states.
- **Error pages:** error boundaries for the app, the dashboard and global errors.
- **Security headers:** `frame-ancestors`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`.
- **403 status:** the no-access page returns a real HTTP 403.
- **Neon:** the stateless HTTP driver for serverless.

**Deferred:**
- **No login rate limiting:** the demo passwords are public anyway.
- **Sessions can't be revoked:** that needs a session table.
- **Sharing reveals whether an email has an account:** acceptable for a closed demo.
- **CSRF relies on `SameSite=Lax` only:** there's no Origin check.
- **Prisma errors are logged in full,** which can include document content.
- **No pagination.**
- **A Prisma CLI advisory:** build-time only, and the only fix is a downgrade.

## Known limitations

- **No merging of concurrent edits.** If two people edit the same document, the second save gets a conflict and that person must reload to get the other version. Their unsaved changes are lost unless they copy them first. Titles are last-write-wins.
- **No login rate limiting.** Sessions last 7 days and logout only clears the cookie.
- **Every save sends the whole document,** so documents are capped at 4 MB of JSON (under Vercel's 4.5 MB request limit).
- **The editor has a fixed formatting set** (B/I/U, H1–H3, lists): no links, tables, code or images.
- **Lists aren't paginated,** which is fine at demo scale.
- **The live demo has one shared database,** so all reviewers see each other's changes.
- **No end-to-end browser tests.** I checked UI flows by hand in a browser.

## Next, with 2–4 more hours

1. **Better conflict handling:** keep the losing tab's content as a draft and show both versions, instead of asking for a copy-paste.
2. **Login rate limiting** (Postgres attempts table) and an Origin check on mutating requests.
3. **Playwright end-to-end test** of the reviewer path: share, change role, revoke.
4. **Lightweight version history:** snapshot on each successful save, capped per document, with restore.
5. **Images:** upload to Vercel Blob, and keep images from .docx imports.
