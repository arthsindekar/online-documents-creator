import { PrismaNeonHttp } from "@prisma/adapter-neon";
import { Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import { env } from "@/lib/env";

// Neon's HTTP driver: every query is a single stateless HTTPS request, so there is no
// connection pool for a frozen or recycled serverless function to leave half-dead.
// Limitation: no transactions. That includes the implicit ones Prisma uses for a write that
// also reads relations (e.g. `create` with a relation in `select`), so keep writes to one
// table and read related rows separately. Every service call is checked against Neon in this mode.
//
// Created on first use (not at import) so `next build` doesn't need DATABASE_URL.
// Cached on globalThis so dev hot reloads reuse one client.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  globalForPrisma.prisma ??= new PrismaClient({
    adapter: new PrismaNeonHttp(env.DATABASE_URL(), {}),
  });
  return globalForPrisma.prisma;
}

/**
 * A unique-constraint violation. The HTTP driver reports Postgres's own code (23505)
 * instead of Prisma's P2002, so accept both.
 */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2002" || err.code === "23505");
}
