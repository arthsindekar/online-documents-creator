// Single source of truth for the seeded reviewer accounts (used by prisma/seed.ts and the login page).
// Demo-only credentials, published on purpose so reviewers can sign in without a signup flow.
export const DEMO_PASSWORD = "demo1234";

export const DEMO_ACCOUNTS = [
  { email: "alice@demo.com", name: "Alice", note: "owns the sample document" },
  { email: "bob@demo.com", name: "Bob", note: "editor on the sample document" },
  { email: "carol@demo.com", name: "Carol", note: "viewer on the sample document" },
] as const;
