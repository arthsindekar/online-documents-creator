import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse, UnauthorizedError } from "@/lib/errors";
import { getUserById } from "@/lib/services/auth";

export async function GET() {
  try {
    const { userId } = await requireSession();
    const user = await getUserById(userId);
    if (!user) throw new UnauthorizedError(); // valid token, but the user no longer exists
    return NextResponse.json({ user });
  } catch (err) {
    return toErrorResponse(err);
  }
}
