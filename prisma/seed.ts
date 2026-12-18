// Idempotent: safe to run repeatedly, including against production.
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../lib/generated/prisma/client";
import { hashPassword } from "../lib/auth/password";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../lib/demo-accounts";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });

  try {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const users = await Promise.all(
      DEMO_ACCOUNTS.map(({ email, name }) =>
        db.user.upsert({
          where: { email },
          update: { name, passwordHash }, // re-seeding also resets the demo password
          create: { email, name, passwordHash },
        }),
      ),
    );
    const [alice, bob, carol] = users;

    const welcomeTitle = "Welcome to Docs";
    const existing = await db.document.findFirst({ where: { ownerId: alice.id, title: welcomeTitle } });
    if (!existing) {
      await db.document.create({
        data: {
          title: welcomeTitle,
          ownerId: alice.id,
          content: {
            type: "doc",
            content: [
              { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Welcome" }] },
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "Alice owns this document. Bob can " },
                  { type: "text", marks: [{ type: "bold" }], text: "edit" },
                  { type: "text", text: " it and Carol can only " },
                  { type: "text", marks: [{ type: "italic" }], text: "view" },
                  { type: "text", text: " it." },
                ],
              },
            ],
          },
          shares: {
            create: [
              { userId: bob.id, role: "EDITOR" },
              { userId: carol.id, role: "VIEWER" },
            ],
          },
        },
      });
    }
    console.log(`Seeded ${users.length} users (password: ${DEMO_PASSWORD})`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
