# Build plan (approved)

Proposed by Claude from CLAUDE.md, approved with the recommended defaults.

## Decisions taken
| Decision | Choice | Why |
|---|---|---|
| Next.js version | 16.3.x (latest patch) | Pinned in CLAUDE.md |
| Prisma | 7.x stable + `@prisma/adapter-neon` + `prisma.config.ts` | Prisma 7 requires a driver adapter; Neon's adapter matches the target DB |
| Password hashing | `bcryptjs` | Pure JS; no native binary issues on Vercel |
| Server-side import | `@tiptap/html` `generateJSON` with the shared extension list | Turns imported HTML into TipTap JSON and drops anything the schema doesn't support (also strips XSS) |
| Seed runner | `tsx` (dev only) | Runs the TS seed reliably against Prisma's generated TS client |
| Concurrency | `version` column + 409 on stale save | No real-time editing, so detect conflicting saves instead of losing them silently |
| Reads | Page server components call services directly | Faster first paint; same access layer as the API; no Server Actions |
| Delete document | Included only if time allows; first thing to cut | Not in core scope |
| Content validation (Phase 2) | Validate saved content against the editor's own TipTap schema, plus heading levels 1–3 | Replaces "top level only": a bad payload could otherwise be stored and break the editor for everyone. Added `@tiptap/core` explicitly (already installed by TipTap) |
| Import errors (Phase 3) | Unsupported type → 415 (the plan said 400); empty → 400; too big → 413; corrupt / not text → 422 | 415 is the precise status for a rejected file type |
| Content size cap (Phase 3) | Raised from 1MB to 4MB of TipTap JSON; imports are held to it | Every save sends the whole doc and Vercel caps bodies at ~4.5MB. Imports must stay saveable, or an imported doc could never be edited |
| Re-sharing (Phase 4) | `POST` no longer upserts; an existing share returns 409 `ALREADY_SHARED` with the current role, and the dialog offers "Change to … instead" (`PATCH`) | Silently changing someone's role from the "add" form is surprising; the owner should confirm it |
| Page URLs (Phase 2) | Dashboard `/docs`, editor `/docs/[id]`; API stays `/api/documents` | Editor URL was specified as `/docs/[id]`; the dashboard moved with it for consistency |

## Data model
- `User` (email unique, lowercased; bcrypt hash)
- `Document` (title, TipTap JSON `content`, `version`, `ownerId`, cascade from owner)
- `DocumentShare` (role `VIEWER | EDITOR`, unique on `documentId + userId`, cascade from both sides)
- The owner never has a share row; ownership comes from `ownerId` alone.

## Access rules (`lib/access.ts`)
| Role | view | edit | manage (share/delete) |
|---|---|---|---|
| OWNER | ✓ | ✓ | ✓ |
| EDITOR | ✓ | ✓ | |
| VIEWER | ✓ | | |
| none | 403 | 403 | 403 |

**Changed in Phase 2:** a document that exists but isn't shared with you returns **403** (page: "You don't have access… ask the owner to share it"), not 404. IDs are unguessable cuids, so this leaks nothing useful, and it's the more helpful message when someone opens a link before it's shared with them. Missing documents return 404.

## API
| Method & path | Access | Success | Errors |
|---|---|---|---|
| `POST /api/auth/login` | public | 200 + cookie | 400, 401 |
| `POST /api/auth/logout` | any | 204 | |
| `GET /api/documents` | session | 200 `{ owned, shared }` | 401 |
| `POST /api/documents` | session | 201 | 400 |
| `GET /api/documents/:id` | view | 200 | 403, 404 |
| `PATCH /api/documents/:id` | edit | 200 `{ version, updatedAt }` | 400, 403, 404, 409 |
| `DELETE /api/documents/:id` (optional) | manage | 204 | 403, 404 |
| `POST /api/documents/import` | session | 201 | 400, 413, 415, 422 |
| `GET /api/documents/:id/shares` | manage | 200 | 403, 404 |
| `POST /api/documents/:id/shares` | manage | 201 | 400, 403, 404, 409 `ALREADY_SHARED` |
| `PATCH /api/documents/:id/shares/:userId` | manage | 200 | 400, 403, 404 |
| `DELETE /api/documents/:id/shares/:userId` | manage | 204 | 403, 404 |

Error body: `{ error: { code, message, fields? } }`.

## Build order and cut list
1. Auth skeleton + first deploy
2. Document CRUD + editor + autosave
3. Sharing
4. Upload/import
5. Tests, README, polish

If time runs short, cut in this order: delete document, then changing a share's role in place (remove and re-add instead).

## Risks
See the proposal: import pipeline (spike early), lost writes (version + 409), authorization bugs (pure `access.ts` + test matrix), version drift (check docs), deployment surprises (deploy the skeleton first), timebox overrun (cut list above).
