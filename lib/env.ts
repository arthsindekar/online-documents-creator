// Values are read lazily so `next build` doesn't need runtime secrets. assertEnv() runs once at
// server startup (instrumentation.ts) so a misconfigured deploy fails with a clear message
// instead of an unexplained 500 on every page.

export const REQUIRED_ENV = ["DATABASE_URL", "DIRECT_URL", "JWT_SECRET"] as const;
const JWT_SECRET_MIN = 32;

export function envProblems(source: Record<string, string | undefined> = process.env): string[] {
  const problems: string[] = REQUIRED_ENV.filter((name) => !source[name]).map((name) => `${name} is not set`);
  const secret = source.JWT_SECRET;
  if (secret && secret.length < JWT_SECRET_MIN) problems.push(`JWT_SECRET must be at least ${JWT_SECRET_MIN} characters`);
  return problems;
}

export function assertEnv(source: Record<string, string | undefined> = process.env): void {
  const problems = envProblems(source);
  if (problems.length === 0) return;
  throw new Error(
    `Missing or invalid environment variables:\n  - ${problems.join("\n  - ")}\n` +
      "Set them in .env locally (see .env.example) or in the Vercel project settings.",
  );
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const env = {
  DATABASE_URL: () => required("DATABASE_URL"),
  JWT_SECRET: () => {
    const secret = required("JWT_SECRET");
    if (secret.length < JWT_SECRET_MIN) throw new Error(`JWT_SECRET must be at least ${JWT_SECRET_MIN} characters`);
    return secret;
  },
};
