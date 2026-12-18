# Docs: a small collaborative document editor

A web app for writing and sharing rich-text documents. You sign in, create or import a document, edit it with basic formatting (bold, italic, underline, headings 1–3, bullet and numbered lists), and it saves automatically. The owner can share a document by email with Viewer or Editor access. The dashboard separates **My documents** from **Shared with me**. Built with Next.js 16, TipTap, Prisma and Neon Postgres, and deployed on Vercel.

**Live:** https://online-documents-creator.vercel.app/

More detail: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/AUDIT.md](docs/AUDIT.md)

## Demo accounts

All accounts use the password **`demo1234`**. They're also listed on the login page.

| Email | Role on "Welcome to Docs" |
|---|---|
| `alice@demo.com` | Owner |
| `bob@demo.com` | Editor |
| `carol@demo.com` | Viewer |

There's no signup. The live site has one shared database, so other reviewers' edits may show up.

## 2-minute reviewer path (sharing)

Use two windows, one normal and one private, so you can be signed in as two people at once.

1. **Window A:** sign in as **alice@demo.com**. Click **New document**, type a title and a few lines, and make one word **bold** and one line a heading. Wait for **Saved**.
2. Click **Share**, enter `carol@demo.com`, choose **Viewer**, and click Add.
3. **Window B:** sign in as **carol@demo.com**. The document is under **Shared with me**. Open it: it's marked **View only**, has no toolbar, and can't be edited.
4. **Window A:** in Share, change Carol to **Editor**. **Window B:** reload. Carol now has the toolbar, and her edits save. Reload Window A to see them.
5. **Window A:** **Remove** Carol. **Window B:** reload. She gets a **403** "You don't have access to this document" page.

Also worth trying:
- **Import:** use **Import file** with `tests/fixtures/sample.docx` from this repo.
- **Save conflict:** open the same document as Alice and Bob, edit in both, and see the conflict banner.

## Run locally

You need Node 22+ and a Postgres database (a free Neon project works).

```bash
npm install                 # also runs prisma generate
cp .env.example .env        # fill in the three variables below
npx prisma migrate deploy   # create the tables
npm run db:seed             # demo users and the shared welcome document
npm run dev                 # http://localhost:3000
```

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Pooled connection string (the Neon host contains `-pooler`), used by the app |
| `DIRECT_URL` | Direct connection string, used by migrations |
| `JWT_SECRET` | At least 32 random characters: `openssl rand -base64 32` |

The server checks these at startup and logs any that are missing.

The seed is safe to rerun. It doesn't create duplicates, but it does reset the demo passwords. It never runs automatically. To seed a deployed database:
```bash
DATABASE_URL='<pooled connection string>' npm run db:seed
```

## Tests

```bash
npm test                                  # Vitest: 175 tests, no database or network needed
npm run typecheck && npm run lint
```

The tests cover:
- the permission matrix
- every route's validation and error codes, and the services (with Prisma mocked)
- the import converters, using real fixture files
- the zip-bomb guard
- the autosave state machine
- the env check

## Importing files

| Type | Notes |
|---|---|
| `.txt` | UTF-8 text. Each line becomes a paragraph; Markdown syntax stays as literal text. |
| `.md`, `.markdown` | Headings, bold, italic and lists are kept. |
| `.docx` | Headings, bold, italic, underline and lists are kept. |

- **Size:** files up to **4 MB** (Vercel's request limit is about 4.5 MB). The converted document must also fit the 4 MB save limit.
- **Images:** skipped. The text around them is kept.
- **Unsupported formatting** is dropped and H4–H6 become paragraphs.
- **Title:** the new document's title is the filename without its extension.
- **Errors:** unsupported, empty, oversized and corrupt files each get their own message. A `.docx` that would unpack to more than 20 MB is rejected.

## Deploying (Vercel + Neon)

`vercel.json` runs `npm run vercel-build` (`scripts/vercel-build.sh`):
- **Every build:** `prisma generate`, then `next build`.
- **Production deploys only:** before the build, the env-var check and `prisma migrate deploy`.
- **Preview deploys:** never migrate.
- **Seeding:** always manual (see above).

Set `DATABASE_URL`, `DIRECT_URL` and `JWT_SECRET` for both Production and Preview.
