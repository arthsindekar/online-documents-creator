# Docs: a small collaborative document editor

Next.js 16 (App Router) + TipTap + Prisma/Neon Postgres. Design notes are in [docs/PLAN.md](docs/PLAN.md), the build log in [docs/PROCESS.md](docs/PROCESS.md), and the hardening audit in [docs/AUDIT.md](docs/AUDIT.md).

## Run locally

Requires Node 22+.

```bash
npm install                 # also runs prisma generate
cp .env.example .env        # then fill in DATABASE_URL, DIRECT_URL and JWT_SECRET
npx prisma migrate deploy   # create the tables
npm run db:seed             # demo users and a shared welcome document
npm run dev
```

The server checks `DATABASE_URL`, `DIRECT_URL` and `JWT_SECRET` at startup and logs which ones are missing.

Demo accounts (password `demo1234`): `alice@demo.com` (owner of the welcome doc), `bob@demo.com` (can edit it), `carol@demo.com` (can view it).

## Checks

```bash
npm run typecheck && npm run lint && npm test
```

Tests need no database or network.

## Deploying (Vercel)

`vercel.json` makes Vercel run `npm run vercel-build`. That script (`scripts/vercel-build.sh`) always runs `prisma generate` and `next build`. On **production** deploys only, it also checks the env vars and runs `prisma migrate deploy`. Preview deploys never migrate.

**Seeding is manual and never runs in a build.** Run it once against a new database. A `DATABASE_URL` set in the shell takes precedence over `.env`:

```bash
DATABASE_URL='<production pooled connection string>' npm run db:seed
```

It is safe to rerun: users are upserted by email and the welcome document by a fixed id, so nothing is duplicated and edits to the welcome doc are kept. Rerunning does reset the demo accounts' passwords to `demo1234`.
