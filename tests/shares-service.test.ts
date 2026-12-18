import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlreadySharedError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { createFakeDb } from "./helpers/fake-db";

let db: ReturnType<typeof createFakeDb>;
vi.mock("@/lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db")>()),
  getDb: () => db,
}));

const { addShare, listShares, removeShare, updateShareRole } = await import("@/lib/services/shares");
const { getDocument, listDocuments, updateDocument } = await import("@/lib/services/documents");

beforeEach(() => {
  db = createFakeDb({
    users: [
      { id: "alice", email: "alice@demo.com", name: "Alice" },
      { id: "bob", email: "bob@demo.com", name: "Bob" },
      { id: "carol", email: "carol@demo.com", name: "Carol" },
    ],
    docs: [{ id: "d1", title: "Plan", ownerId: "alice" }],
  });
});

describe("addShare", () => {
  it.each(["P2002", "23505"])(
    "reports a share created concurrently (unique violation %s) as already shared",
    async (code) => {
      // Someone else shares with Bob after our duplicate check but before our insert.
      db.documentShare.create = async () => {
        db.state.shares.push({ documentId: "d1", userId: "bob", role: "VIEWER", createdAt: new Date() });
        throw new Prisma.PrismaClientKnownRequestError("duplicate key", { code, clientVersion: "test" });
      };
      const err = await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" }).catch((e) => e);
      expect(err).toBeInstanceOf(AlreadySharedError);
      expect(err.details).toEqual({ share: { userId: "bob", name: "Bob", role: "VIEWER" } });
    },
  );

  it("shares by email with the chosen role", async () => {
    const share = await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" });
    expect(share).toEqual({ userId: "bob", email: "bob@demo.com", name: "Bob", role: "EDITOR" });
    expect(await listShares("alice", "d1")).toHaveLength(1);
  });

  it("404s for an email with no account", async () => {
    await expect(addShare("alice", "d1", { email: "nobody@demo.com", role: "VIEWER" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects sharing with yourself", async () => {
    await expect(addShare("alice", "d1", { email: "alice@demo.com", role: "VIEWER" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("reports an existing share with its current role instead of duplicating it", async () => {
    await addShare("alice", "d1", { email: "bob@demo.com", role: "VIEWER" });
    const err = await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" }).catch((e) => e);
    expect(err).toBeInstanceOf(AlreadySharedError);
    expect(err.details).toEqual({ share: { userId: "bob", name: "Bob", role: "VIEWER" } });
    expect(db.state.shares).toHaveLength(1);
  });
});

describe("only the owner manages sharing", () => {
  beforeEach(async () => {
    await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" });
    await addShare("alice", "d1", { email: "carol@demo.com", role: "VIEWER" });
  });

  it.each(["bob", "carol"])("%s (a share holder) gets 403 on every share operation", async (user) => {
    await expect(listShares(user, "d1")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(addShare(user, "d1", { email: "alice@demo.com", role: "EDITOR" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateShareRole(user, "d1", "carol", "EDITOR")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(removeShare(user, "d1", "carol")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a stranger gets 403 too", async () => {
    db.state.users.push({ id: "dave", email: "dave@demo.com", name: "Dave" });
    await expect(listShares("dave", "d1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("404 for changing or removing someone without a share", async () => {
    db.state.users.push({ id: "dave", email: "dave@demo.com", name: "Dave" });
    await expect(updateShareRole("alice", "d1", "dave", "EDITOR")).rejects.toBeInstanceOf(NotFoundError);
    await expect(removeShare("alice", "d1", "dave")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("access changes take effect on the next request", () => {
  const content = { type: "doc" as const, content: [{ type: "paragraph" }] };

  it("EDITOR → VIEWER: Bob can no longer save and opens the doc read-only", async () => {
    await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" });
    await expect(updateDocument("bob", "d1", { title: "Bob's edit" })).resolves.toBeDefined();

    await updateShareRole("alice", "d1", "bob", "VIEWER");
    await expect(updateDocument("bob", "d1", { content, version: 0 })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getDocument("bob", "d1")).role).toBe("VIEWER");
  });

  it("revoke: Bob gets 403 and the doc leaves his Shared with me", async () => {
    await addShare("alice", "d1", { email: "bob@demo.com", role: "EDITOR" });
    expect((await listDocuments("bob")).shared.map((d) => d.id)).toEqual(["d1"]);

    await removeShare("alice", "d1", "bob");
    await expect(getDocument("bob", "d1")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateDocument("bob", "d1", { title: "x" })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await listDocuments("bob")).shared).toEqual([]);
  });
});
