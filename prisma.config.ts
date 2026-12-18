import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer loads .env itself. Use Node's built-in loader (no dotenv dependency).
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need Neon's direct (non-pooled) connection; the app uses the pooled one.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
