import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { env } from "@/lib/env";

// Created on first use (not at import) so `next build` doesn't need DATABASE_URL.
// Cached on globalThis so dev hot reloads reuse one client.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  globalForPrisma.prisma ??= new PrismaClient({
    adapter: new PrismaNeon({ connectionString: env.DATABASE_URL() }),
  });
  return globalForPrisma.prisma;
}
