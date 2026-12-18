import { clearSessionCookie } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await clearSessionCookie();
    return new Response(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
