import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/errors";

const requireSession = vi.fn();
const getUserById = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireSession: () => requireSession() }));
vi.mock("@/lib/services/auth", () => ({ getUserById: (id: string) => getUserById(id) }));

const { GET } = await import("@/app/api/auth/me/route");

describe("GET /api/auth/me", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the signed-in user", async () => {
    const user = { id: "u1", email: "alice@demo.com", name: "Alice" };
    requireSession.mockResolvedValue({ userId: "u1" });
    getUserById.mockResolvedValue(user);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user });
  });

  it("returns 401 without a valid session", async () => {
    requireSession.mockRejectedValue(new UnauthorizedError());
    const res = await GET();
    expect(res.status).toBe(401);
    expect(getUserById).not.toHaveBeenCalled();
  });

  it("returns 401 when the token's user has been deleted", async () => {
    requireSession.mockResolvedValue({ userId: "gone" });
    getUserById.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });
});
