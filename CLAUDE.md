# Project: Collaborative Doc Editor (Ajaia take-home assessment)

## Context
Timeboxed (4–6 hrs) take-home for a Full Stack Product Engineer role.
Reviewers value product judgment, deliberate scope cuts, and code clarity
over feature count. Depth in core features > shallow coverage everywhere.
Reviewers must be able to test a live deployment without paying for anything.

## Stack (decided, do not change without asking)
- Next.js 16 (latest 16.3.x patch), App Router, TypeScript strict, Tailwind
- Backend = Route Handlers in app/api (no Server Actions), Node runtime
- Auth: custom session, signed JWT (jose) in httpOnly cookie, bcrypt passwords
- Route protection in proxy.ts (NOT middleware.ts, deprecated in Next 16)
- TipTap (latest) in a 'use client' component, immediatelyRender: false
- Prisma + Neon Postgres (pooled connection string)
- mammoth (.docx), marked (.md); upload route uses runtime = 'nodejs'
- zod for all API input validation
- Vitest for tests; deploy on Vercel

## Next.js 16 rules
- params and searchParams are async: always `await params`
- Check current Next.js 16 and TipTap docs before using any API you're unsure about
- Do not generate Next.js 13/14-era patterns (sync params, middleware.ts, pages router)

## Core scope
1. Documents: create, rename, edit rich text (bold, italic, underline, H1–H3,
   bullet list, numbered list), debounced autosave, reopen
2. Upload: .txt, .md, .docx → creates a new editable doc. Max 4MB
   (Vercel body limit is ~4.5MB). Supported types stated in the UI.
3. Sharing: owner shares by email with a seeded user; roles VIEWER / EDITOR;
   dashboard separates "My documents" and "Shared with me"
4. Persistence: everything in Postgres, survives refresh, formatting preserved
   (content stored as TipTap JSON)
5. Quality: validation, clear error states, meaningful tests, docs

## Out of scope (do NOT build unless I explicitly ask)
Real-time co-editing, comments, version history, password reset, signup,
OAuth, email notifications, folders, search.

## Architecture conventions
- app/api/**/route.ts = thin HTTP layer: parse → validate (zod) → get session
  → call service → map errors to status codes
- lib/services/*.ts = business logic, takes userId explicitly
- lib/access.ts = ALL permission rules (canView, canEdit, canManage); never
  inline permission checks in routes or components
- lib/import.ts = pure file-conversion functions (testable without HTTP)
- Typed errors (NotFoundError, ForbiddenError, ValidationError) mapped to
  404 / 403 / 400 in one helper
- Small, readable components; no premature abstraction

## Working rules
- Ask before adding any dependency not listed above
- After each task: run typecheck, lint, and tests; report results honestly,
  including anything that failed or that you skipped
- Never claim something works unless you ran it or told me how to verify it
- Keep a short summary at the end of each task: what changed, what to test