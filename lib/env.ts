// Read lazily so `next build` doesn't need runtime secrets, but fail loudly on first use.
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const env = {
  DATABASE_URL: () => required("DATABASE_URL"),
  JWT_SECRET: () => {
    const secret = required("JWT_SECRET");
    if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
    return secret;
  },
};
