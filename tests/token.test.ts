import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "@/lib/auth/token";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const OTHER = "another-secret-that-is-at-least-32-characters";

describe("session token", () => {
  it("round-trips the user id", async () => {
    const token = await signSession({ userId: "u1" }, SECRET);
    expect(await verifySession(token, SECRET)).toEqual({ userId: "u1" });
  });

  it("rejects a missing token", async () => {
    expect(await verifySession(undefined, SECRET)).toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSession({ userId: "u1" }, OTHER);
    expect(await verifySession(token, SECRET)).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signSession({ userId: "u1" }, SECRET);
    const [h, , s] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin" })).toString("base64url");
    expect(await verifySession(`${h}.${forged}.${s}`, SECRET)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("u1")
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRET));
    expect(await verifySession(token, SECRET)).toBeNull();
  });

  it("rejects garbage", async () => {
    expect(await verifySession("not.a.jwt", SECRET)).toBeNull();
  });
});
