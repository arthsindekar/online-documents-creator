#!/usr/bin/env bash
# Vercel runs this as the build (package.json "vercel-build"). It never seeds: see README.
set -euo pipefail

prisma generate

# Migrate only production. Preview deployments may point at the same database, and a
# preview branch's migrations must never run against production data.
if [ "${VERCEL_ENV:-}" = "production" ]; then
  tsx scripts/check-env.ts # fail the deploy with a clear message rather than ship a broken site
  prisma migrate deploy
fi

next build
