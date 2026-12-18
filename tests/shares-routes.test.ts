import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlreadySharedError, ForbiddenError, NotFoundError } from "@/lib/errors";

const svc = vi.hoisted(() => ({ listShares: vi.fn(), addShare: vi.fn(), updateShareRole: vi.fn(), removeShare: vi.fn() }));
const requireSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/shares", () => svc);
vi.mock("@/lib/auth/session", () => ({ requireSession }));

const collection = await import("@/app/api/documents/[id]/shares/route");
const item = await import("@/app/api/documents/[id]/shares/[userId]/route");

const ctx = (id = "d1") => ({ params: Promise.resolve({ id }) });
const itemCtx = (userId = "bob") => ({ params: Promise.resolve({ id: "d1", userId }) });
const req = (method: string, body?: unknown) =>
  new Request("http://t", { method, body: body === undefined ? undefined : JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  requireSession.mockResolvedValue({ userId: "alice" });
});

describe("POST /api/documents/[id]/shares", () => {
  it("201 with the new share; email is normalized", async () => {
    svc.addShare.mockResolvedValue({ userId: "bob", email: "bob@demo.com", name: "Bob", role: "EDITOR" });
    const res = await collection.POST(req("POST", { email: " Bob@Demo.com ", role: "EDITOR" }), ctx());
    expect(res.status).toBe(201);
    expect(svc.addShare).toHaveBeenCalledWith("alice", "d1", { email: "bob@demo.com", role: "EDITOR" });
  });

  it.each([
    [{ email: "bob@demo.com", role: "OWNER" }, "role", "Role must be Viewer or Editor"],
    [{ email: "bob@demo.com", role: "admin" }, "role", "Role must be Viewer or Editor"],
    [{ email: "not-an-email", role: "VIEWER" }, "email", "Enter a valid email"],
  ])("400 for %o", async (body, field, message) => {
    const res = await collection.POST(req("POST", body), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields[field]).toEqual([message]);
    expect(svc.addShare).not.toHaveBeenCalled();
  });

  it("409 ALREADY_SHARED includes the existing share so the UI can offer a role change", async () => {
    svc.addShare.mockRejectedValue(new AlreadySharedError({ userId: "bob", name: "Bob", role: "VIEWER" }));
    const res = await collection.POST(req("POST", { email: "bob@demo.com", role: "EDITOR" }), ctx());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: "ALREADY_SHARED",
        message: "Bob already has Viewer access.",
        details: { share: { userId: "bob", name: "Bob", role: "VIEWER" } },
      },
    });
  });

  it("404 for an unknown email", async () => {
    svc.addShare.mockRejectedValue(new NotFoundError("No account uses x@demo.com."));
    expect((await collection.POST(req("POST", { email: "x@demo.com", role: "VIEWER" }), ctx())).status).toBe(404);
  });
});

describe("GET /api/documents/[id]/shares", () => {
  it("403 for a non-owner", async () => {
    svc.listShares.mockRejectedValue(new ForbiddenError());
    expect((await collection.GET(req("GET"), ctx())).status).toBe(403);
  });
});

describe("PATCH/DELETE /api/documents/[id]/shares/[userId]", () => {
  it("PATCH changes the role", async () => {
    svc.updateShareRole.mockResolvedValue({ userId: "bob", email: "bob@demo.com", name: "Bob", role: "VIEWER" });
    const res = await item.PATCH(req("PATCH", { role: "VIEWER" }), itemCtx());
    expect(res.status).toBe(200);
    expect(svc.updateShareRole).toHaveBeenCalledWith("alice", "d1", "bob", "VIEWER");
  });

  it("PATCH rejects an invalid role", async () => {
    expect((await item.PATCH(req("PATCH", { role: "OWNER" }), itemCtx())).status).toBe(400);
    expect(svc.updateShareRole).not.toHaveBeenCalled();
  });

  it("DELETE revokes (204)", async () => {
    expect((await item.DELETE(req("DELETE"), itemCtx())).status).toBe(204);
    expect(svc.removeShare).toHaveBeenCalledWith("alice", "d1", "bob");
  });
});
