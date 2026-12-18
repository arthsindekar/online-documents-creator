import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  UnauthorizedError,
  UnprocessableError,
  ValidationError,
  toErrorResponse,
} from "@/lib/errors";

describe("toErrorResponse", () => {
  it.each([
    [new ValidationError(), 400, "VALIDATION_ERROR"],
    [new UnauthorizedError(), 401, "UNAUTHORIZED"],
    [new ForbiddenError(), 403, "FORBIDDEN"],
    [new NotFoundError(), 404, "NOT_FOUND"],
    [new ConflictError(), 409, "CONFLICT"],
    [new PayloadTooLargeError(), 413, "PAYLOAD_TOO_LARGE"],
    [new UnprocessableError(), 422, "UNPROCESSABLE"],
  ])("maps %o to %i", async (err, status, code) => {
    const res = toErrorResponse(err);
    expect(res.status).toBe(status);
    expect((await res.json()).error.code).toBe(code);
  });

  it("turns a ZodError into a 400 with per-field messages", async () => {
    const result = z.object({ email: z.email() }).safeParse({ email: "nope" });
    const res = toErrorResponse(result.error);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.fields.email).toHaveLength(1);
  });

  it("hides unexpected errors behind a generic 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = toErrorResponse(new Error("db password is hunter2"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("hunter2");
    spy.mockRestore();
  });
});
