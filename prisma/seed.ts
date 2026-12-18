// Run by hand (`npm run db:seed`), never by a build. Idempotent: every row has a stable key
// and is upserted, so rerunning it creates nothing new. It does reset the demo passwords.
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../lib/generated/prisma/client";
import { hashPassword } from "../lib/auth/password";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../lib/demo-accounts";

// Fixed id, so the welcome document is found again even after someone renames it.
const WELCOME_DOC_ID = "seed-welcome-doc";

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

    // `update: {}` leaves the document alone if it exists, so demo edits survive a re-seed.
    await db.document.upsert({
      where: { id: WELCOME_DOC_ID },
      update: {},
      create: {
        id: WELCOME_DOC_ID,
        title: "Welcome to Docs",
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
      },
    });
    for (const [user, role] of [
      [bob, "EDITOR"],
      [carol, "VIEWER"],
    ] as const) {
      await db.documentShare.upsert({
        where: { documentId_userId: { documentId: WELCOME_DOC_ID, userId: user.id } },
        update: {},
        create: { documentId: WELCOME_DOC_ID, userId: user.id, role },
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
