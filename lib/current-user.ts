// For Server Components: the signed-in user, or a redirect to /login.
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getUserById, type PublicUser } from "@/lib/services/auth";

export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getSession();
  return session ? getUserById(session.userId) : null; // null also for a since-deleted user
}

export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
