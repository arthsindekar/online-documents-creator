import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/errors";

const svc = vi.hoisted(() => ({
  listDocuments: vi.fn(),
  createDocument: vi.fn(),
  getDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocument: vi.fn(),
}));
const requireSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/documents", () => svc);
vi.mock("@/lib/auth/session", () => ({ requireSession }));

const collection = await import("@/app/api/documents/route");
const item = await import("@/app/api/documents/[id]/route");

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (body: unknown) => ({ method: "PATCH", body: JSON.stringify(body) });
const content = { type: "doc", content: [{ type: "paragraph" }] };

beforeEach(() => {
  vi.clearAllMocks();
  requireSession.mockResolvedValue({ userId: "u1" });
});

describe("/api/documents", () => {
  it("GET returns 401 without a session", async () => {
    requireSession.mockRejectedValue(new UnauthorizedError());
    expect((await collection.GET()).status).toBe(401);
  });

  it("POST with no body creates an untitled doc (201)", async () => {
    svc.createDocument.mockResolvedValue({ id: "d1", title: "Untitled document" });
    const res = await collection.POST(new Request("http://t/api/documents", { method: "POST" }));
    expect(res.status).toBe(201);
    expect(svc.createDocument).toHaveBeenCalledWith("u1", {});
  });

  it("POST rejects a blank title (400)", async () => {
    const res = await collection.POST(new Request("http://t/api/documents", { method: "POST", body: JSON.stringify({ title: "  " }) }));
    expect(res.status).toBe(400);
    expect(svc.createDocument).not.toHaveBeenCalled();
  });
});

describe("/api/documents/[id]", () => {
  it.each([
    [new NotFoundError(), 404],
    [new ForbiddenError(), 403],
  ])("GET maps %o to %i", async (err, status) => {
    svc.getDocument.mockRejectedValue(err);
    expect((await item.GET(new Request("http://t"), ctx("d1"))).status).toBe(status);
  });

  it("PATCH content without version is a 400 and never reaches the service", async () => {
    const res = await item.PATCH(new Request("http://t", json({ content })), ctx("d1"));
    expect(res.status).toBe(400);
    expect(svc.updateDocument).not.toHaveBeenCalled();
  });

  it("PATCH with unsupported content is a 400", async () => {
    const res = await item.PATCH(new Request("http://t", json({ content: { type: "doc", content: [{ type: "script" }] }, version: 1 })), ctx("d1"));
    expect(res.status).toBe(400);
  });

  it("PATCH returns the new version", async () => {
    svc.updateDocument.mockResolvedValue({ title: "T", version: 2, updatedAt: new Date() });
    const res = await item.PATCH(new Request("http://t", json({ content, version: 1 })), ctx("d1"));
    expect(res.status).toBe(200);
    expect((await res.json()).version).toBe(2);
    expect(svc.updateDocument).toHaveBeenCalledWith("u1", "d1", { content, version: 1 });
  });

  it("PATCH maps a stale version to 409", async () => {
    svc.updateDocument.mockRejectedValue(new ConflictError());
    const res = await item.PATCH(new Request("http://t", json({ content, version: 1 })), ctx("d1"));
    expect(res.status).toBe(409);
  });

  it("DELETE returns 204, or 403 for a non-owner", async () => {
    expect((await item.DELETE(new Request("http://t"), ctx("d1"))).status).toBe(204);
    svc.deleteDocument.mockRejectedValue(new ForbiddenError());
    expect((await item.DELETE(new Request("http://t"), ctx("d1"))).status).toBe(403);
  });
});
