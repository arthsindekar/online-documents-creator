import { canEdit, canManage, canView, getRole, type Role } from "@/lib/access";
import { getDb } from "@/lib/db";
import { EMPTY_DOC } from "@/lib/editor/empty-doc";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { TiptapDoc, UpdateDocumentInput } from "@/lib/validation";

export type DocumentSummary = { id: string; title: string; updatedAt: Date };
export type SharedDocumentSummary = DocumentSummary & { role: "EDITOR" | "VIEWER"; ownerName: string };

export type DocumentDetail = {
  id: string;
  title: string;
  content: TiptapDoc;
  version: number;
  updatedAt: Date;
  role: Role;
  ownerName: string;
};

// Validated TipTap JSON came from JSON.parse, so it is always valid Prisma JSON input.
const toJson = (doc: TiptapDoc) => doc as Prisma.InputJsonObject;

/** Loads a document and the caller's role. 404 if it doesn't exist, 403 if the caller has no role. */
export async function loadForUser(userId: string, id: string) {
  const doc = await getDb().document.findUnique({
    where: { id },
    include: {
      shares: { select: { userId: true, role: true } },
      owner: { select: { name: true } },
    },
  });
  if (!doc) throw new NotFoundError("Document not found");
  const role = getRole(userId, doc);
  if (!canView(role)) throw new ForbiddenError("You don't have access to this document");
  return { doc, role: role as Role };
}

export async function listDocuments(userId: string): Promise<{ owned: DocumentSummary[]; shared: SharedDocumentSummary[] }> {
  const db = getDb();
  const [owned, shares] = await Promise.all([
    db.document.findMany({
      where: { ownerId: userId },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.documentShare.findMany({
      where: { userId },
      select: {
        role: true,
        document: { select: { id: true, title: true, updatedAt: true, owner: { select: { name: true } } } },
      },
      orderBy: { document: { updatedAt: "desc" } },
    }),
  ]);
  return {
    owned,
    shared: shares.map(({ role, document: { owner, ...doc } }) => ({ ...doc, role, ownerName: owner.name })),
  };
}

export async function createDocument(userId: string, input: { title?: string; content?: TiptapDoc }) {
  return getDb().document.create({
    data: { ownerId: userId, title: input.title ?? "Untitled document", content: toJson(input.content ?? EMPTY_DOC) },
    select: { id: true, title: true },
  });
}

export async function getDocument(userId: string, id: string): Promise<DocumentDetail> {
  const { doc, role } = await loadForUser(userId, id);
  return {
    id: doc.id,
    title: doc.title,
    content: doc.content as TiptapDoc,
    version: doc.version,
    updatedAt: doc.updatedAt,
    role,
    ownerName: doc.owner.name,
  };
}

export async function updateDocument(userId: string, id: string, input: UpdateDocumentInput) {
  const { role } = await loadForUser(userId, id);
  if (!canEdit(role)) throw new ForbiddenError("You can view this document but not edit it");
  const db = getDb();

  if (input.content === undefined) {
    // Title only: last write wins, version untouched.
    return db.document.update({
      where: { id },
      data: { title: input.title },
      select: { title: true, version: true, updatedAt: true },
    });
  }

  // Content: compare-and-swap on version so a stale tab can't silently overwrite newer edits.
  const { count } = await db.document.updateMany({
    where: { id, version: input.version },
    data: {
      content: toJson(input.content),
      ...(input.title !== undefined && { title: input.title }),
      version: { increment: 1 },
    },
  });
  if (count === 0) throw new ConflictError();
  return db.document.findUniqueOrThrow({ where: { id }, select: { title: true, version: true, updatedAt: true } });
}

export async function deleteDocument(userId: string, id: string): Promise<void> {
  const { role } = await loadForUser(userId, id);
  if (!canManage(role)) throw new ForbiddenError("Only the owner can delete this document");
  await getDb().document.delete({ where: { id } });
}
