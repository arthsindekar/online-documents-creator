import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/errors";

const authenticate = vi.fn();
const createSessionCookie = vi.fn();
vi.mock("@/lib/services/auth", () => ({ authenticate: (...a: unknown[]) => authenticate(...a) }));
vi.mock("@/lib/auth/session", () => ({ createSessionCookie: (...a: unknown[]) => createSessionCookie(...a) }));

const { POST } = await import("@/app/api/auth/login/route");

function post(body: string) {
  return POST(new Request("http://test/api/auth/login", { method: "POST", body }));
}

describe("POST /api/auth/login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("normalizes the email, sets the session cookie and returns the user", async () => {
    const user = { id: "u1", email: "alice@example.com", name: "Alice" };
    authenticate.mockResolvedValue(user);
    const res = await post(JSON.stringify({ email: "  Alice@Example.COM ", password: "pw" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user });
    expect(authenticate).toHaveBeenCalledWith({ email: "alice@example.com", password: "pw" });
    expect(createSessionCookie).toHaveBeenCalledWith("u1");
  });

  it("returns 400 with field errors for invalid input, without calling the service", async () => {
    const res = await post(JSON.stringify({ email: "not-an-email", password: "" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(Object.keys(body.error.fields).sort()).toEqual(["email", "password"]);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    const res = await post("{not json");
    expect(res.status).toBe(400);
  });

  it("returns 401 and sets no cookie for bad credentials", async () => {
    authenticate.mockRejectedValue(new UnauthorizedError("Incorrect email or password"));
    const res = await post(JSON.stringify({ email: "alice@example.com", password: "wrong" }));
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toBe("Incorrect email or password");
    expect(createSessionCookie).not.toHaveBeenCalled();
  });
});
