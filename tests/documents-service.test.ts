import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";

const db = vi.hoisted(() => ({
  document: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));

const { getDocument, updateDocument, deleteDocument } = await import("@/lib/services/documents");

const content = { type: "doc" as const, content: [{ type: "paragraph" }] };
const stored = {
  id: "d1",
  title: "Plan",
  content,
  version: 4,
  updatedAt: new Date(),
  ownerId: "owner",
  owner: { name: "Alice" },
  shares: [
    { userId: "editor", role: "EDITOR" },
    { userId: "viewer", role: "VIEWER" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  db.document.findUnique.mockResolvedValue(stored);
  db.document.findUniqueOrThrow.mockResolvedValue({ title: "Plan", version: 5, updatedAt: new Date() });
});

describe("getDocument", () => {
  it("returns the doc with the caller's role", async () => {
    expect((await getDocument("viewer", "d1")).role).toBe("VIEWER");
    expect((await getDocument("owner", "d1")).role).toBe("OWNER");
  });
  it("404s for a missing doc", async () => {
    db.document.findUnique.mockResolvedValue(null);
    await expect(getDocument("owner", "nope")).rejects.toBeInstanceOf(NotFoundError);
  });
  it("403s for a user with no access", async () => {
    await expect(getDocument("stranger", "d1")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateDocument", () => {
  it("lets an editor save content with a compare-and-swap on version", async () => {
    db.document.updateMany.mockResolvedValue({ count: 1 });
    const result = await updateDocument("editor", "d1", { content, version: 4 });
    expect(result.version).toBe(5);
    expect(db.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "d1", version: 4 }, data: expect.objectContaining({ version: { increment: 1 } }) }),
    );
  });

  it("throws ConflictError when the version is stale", async () => {
    db.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(updateDocument("owner", "d1", { content, version: 3 })).rejects.toBeInstanceOf(ConflictError);
  });

  it("renames without touching the version", async () => {
    db.document.update.mockResolvedValue({ title: "New", version: 4, updatedAt: new Date() });
    await updateDocument("owner", "d1", { title: "New" });
    expect(db.document.update).toHaveBeenCalledWith(expect.objectContaining({ data: { title: "New" } }));
    expect(db.document.updateMany).not.toHaveBeenCalled();
  });

  it("forbids viewers and writes nothing", async () => {
    await expect(updateDocument("viewer", "d1", { title: "Hacked" })).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.document.update).not.toHaveBeenCalled();
    expect(db.document.updateMany).not.toHaveBeenCalled();
  });

  it("forbids a VIEWER saving content (and never attempts the write)", async () => {
    await expect(updateDocument("viewer", "d1", { content, version: 4 })).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.document.updateMany).not.toHaveBeenCalled();
  });

  it("forbids strangers", async () => {
    await expect(updateDocument("stranger", "d1", { content, version: 4 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("deleteDocument", () => {
  it("lets the owner delete", async () => {
    await deleteDocument("owner", "d1");
    expect(db.document.delete).toHaveBeenCalledWith({ where: { id: "d1" } });
  });
  it.each(["editor", "viewer", "stranger"])("forbids %s", async (user) => {
    await expect(deleteDocument(user, "d1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.document.delete).not.toHaveBeenCalled();
  });
});
