// Optimistic check only: reads and verifies the cookie, never touches the database.
// Real authorization happens in route handlers and services (requireSession + lib/access.ts).
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";

export async function proxy(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  // Protected pages only. API routes return 401 JSON themselves instead of redirecting.
  // "/login → /documents when signed in" is done in the login page, which checks the user
  // still exists; doing it here could loop for a valid token whose user was deleted.
  matcher: ["/", "/documents/:path*"],
};
