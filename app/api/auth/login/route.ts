import { NextResponse } from "next/server";
import { createSessionCookie } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";
import { readJson } from "@/lib/http";
import { authenticate } from "@/lib/services/auth";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const input = loginSchema.parse(await readJson(req));
    const user = await authenticate(input);
    await createSessionCookie(user.id);
    return NextResponse.json({ user });
  } catch (err) {
    return toErrorResponse(err);
  }
}
