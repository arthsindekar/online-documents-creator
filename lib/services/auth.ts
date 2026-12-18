import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { UnauthorizedError } from "@/lib/errors";
import type { LoginInput } from "@/lib/validation";

export type PublicUser = { id: string; email: string; name: string };

// Compared against when the email is unknown, so a wrong email and a wrong password take the same time.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

export async function authenticate({ email, password }: LoginInput): Promise<PublicUser> {
  const user = await getDb().user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok) throw new UnauthorizedError("Incorrect email or password");
  return { id: user.id, email: user.email, name: user.name };
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  return getDb().user.findUnique({ where: { id }, select: { id: true, email: true, name: true } });
}
