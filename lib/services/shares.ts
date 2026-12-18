import { canManage } from "@/lib/access";
import { getDb, isUniqueViolation } from "@/lib/db";
import { AlreadySharedError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { loadForUser } from "@/lib/services/documents";
import type { ShareRole } from "@/lib/validation";

export type ShareView = { userId: string; email: string; name: string; role: ShareRole };

const shareSelect = { role: true, user: { select: { id: true, email: true, name: true } } } as const;
const toView = (s: { role: ShareRole; user: { id: string; email: string; name: string } }): ShareView => ({
  userId: s.user.id,
  email: s.user.email,
  name: s.user.name,
  role: s.role,
});

/** Every share operation is owner-only. Non-viewers get 403/404 from loadForUser first. */
async function requireOwner(userId: string, documentId: string) {
  const { doc, role } = await loadForUser(userId, documentId);
  if (!canManage(role)) throw new ForbiddenError("Only the owner can manage sharing");
  return doc;
}

export async function listShares(userId: string, documentId: string): Promise<ShareView[]> {
  await requireOwner(userId, documentId);
  const shares = await getDb().documentShare.findMany({
    where: { documentId },
    select: shareSelect,
    orderBy: { createdAt: "asc" },
  });
  return shares.map(toView);
}

export async function addShare(
  userId: string,
  documentId: string,
  input: { email: string; role: ShareRole },
): Promise<ShareView> {
  const doc = await requireOwner(userId, documentId);
  const db = getDb();

  const target = await db.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, name: true },
  });
  if (!target) throw new NotFoundError(`No account uses ${input.email}. You can only share with existing users.`);
  if (target.id === doc.ownerId) throw new ValidationError("You own this document, so you already have full access.");

  const existing = doc.shares.find((s) => s.userId === target.id);
  if (existing) throw new AlreadySharedError({ userId: target.id, name: target.name, role: existing.role });

  try {
    // Scalar select only: reading the user back in the same call would need a transaction,
    // which the HTTP driver doesn't support (see lib/db.ts). We already have the user.
    const share = await db.documentShare.create({
      data: { documentId, userId: target.id, role: input.role },
      select: { role: true },
    });
    return toView({ role: share.role, user: target });
  } catch (err) {
    // Lost a race with a concurrent share of the same user: report it the same way.
    if (isUniqueViolation(err)) {
      const current = await db.documentShare.findUniqueOrThrow({
        where: { documentId_userId: { documentId, userId: target.id } },
        select: { role: true },
      });
      throw new AlreadySharedError({ userId: target.id, name: target.name, role: current.role });
    }
    throw err;
  }
}

export async function updateShareRole(
  userId: string,
  documentId: string,
  targetUserId: string,
  role: ShareRole,
): Promise<ShareView> {
  await requireOwner(userId, documentId);
  const { count } = await getDb().documentShare.updateMany({ where: { documentId, userId: targetUserId }, data: { role } });
  if (count === 0) throw new NotFoundError("This person doesn't have access to the document");
  const share = await getDb().documentShare.findUniqueOrThrow({
    where: { documentId_userId: { documentId, userId: targetUserId } },
    select: shareSelect,
  });
  return toView(share);
}

/** Takes effect on the user's next request: access is checked against the database every time. */
export async function removeShare(userId: string, documentId: string, targetUserId: string): Promise<void> {
  await requireOwner(userId, documentId);
  const { count } = await getDb().documentShare.deleteMany({ where: { documentId, userId: targetUserId } });
  if (count === 0) throw new NotFoundError("This person doesn't have access to the document");
}
