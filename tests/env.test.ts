import { describe, expect, it } from "vitest";
import { assertEnv, envProblems } from "@/lib/env";

const good = {
  DATABASE_URL: "postgresql://pooled",
  DIRECT_URL: "postgresql://direct",
  JWT_SECRET: "x".repeat(32),
};

describe("startup env check", () => {
  it("passes with everything set", () => {
    expect(envProblems(good)).toEqual([]);
    expect(() => assertEnv(good)).not.toThrow();
  });

  it("names every missing variable in one message", () => {
    expect(() => assertEnv({ DATABASE_URL: "x" })).toThrow(/DIRECT_URL is not set\n {2}- JWT_SECRET is not set/);
  });

  it("treats an empty value as missing", () => {
    expect(envProblems({ ...good, DIRECT_URL: "" })).toEqual(["DIRECT_URL is not set"]);
  });

  it("rejects a short JWT_SECRET", () => {
    expect(envProblems({ ...good, JWT_SECRET: "short" })).toEqual(["JWT_SECRET must be at least 32 characters"]);
  });
});
