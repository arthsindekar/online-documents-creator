// Minimal in-memory stand-in for the Prisma calls the document and share services make.
// Lets tests run real multi-step flows (share → downgrade → revoke) without a database.
type Role = "VIEWER" | "EDITOR";
type User = { id: string; email: string; name: string };
type Doc = { id: string; title: string; ownerId: string; version: number; content: unknown; updatedAt: Date };
type Share = { documentId: string; userId: string; role: Role; createdAt: Date };

export function createFakeDb(seed: { users: User[]; docs: Omit<Doc, "version" | "content" | "updatedAt">[] }) {
  const users = [...seed.users];
  const docs: Doc[] = seed.docs.map((d) => ({ ...d, version: 0, content: { type: "doc" }, updatedAt: new Date() }));
  const shares: Share[] = [];
  const userById = (id: string) => users.find((u) => u.id === id)!;
  const shareView = (s: Share) => ({ role: s.role, user: userById(s.userId) });

  return {
    state: { users, docs, shares },
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: string } }) =>
        users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null,
    },
    document: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const d = docs.find((x) => x.id === where.id);
        if (!d) return null;
        return {
          ...d,
          owner: { name: userById(d.ownerId).name },
          shares: shares.filter((s) => s.documentId === d.id).map(({ userId, role }) => ({ userId, role })),
        };
      },
      findMany: async ({ where }: { where: { ownerId: string } }) => docs.filter((d) => d.ownerId === where.ownerId),
      update: async ({ where, data }: { where: { id: string }; data: Partial<Doc> }) => {
        const d = docs.find((x) => x.id === where.id)!;
        Object.assign(d, data);
        return d;
      },
    },
    documentShare: {
      findMany: async ({ where }: { where: { documentId?: string; userId?: string } }) =>
        shares
          .filter((s) => (where.documentId ? s.documentId === where.documentId : s.userId === where.userId))
          .map((s) => {
            const d = docs.find((x) => x.id === s.documentId)!;
            return { ...shareView(s), document: { ...d, owner: { name: userById(d.ownerId).name } } };
          }),
      create: async ({ data }: { data: Omit<Share, "createdAt"> }) => {
        const s = { ...data, createdAt: new Date() };
        shares.push(s);
        return shareView(s);
      },
      updateMany: async ({ where, data }: { where: { documentId: string; userId: string }; data: { role: Role } }) => {
        const s = shares.find((x) => x.documentId === where.documentId && x.userId === where.userId);
        if (s) s.role = data.role;
        return { count: s ? 1 : 0 };
      },
      deleteMany: async ({ where }: { where: { documentId: string; userId: string } }) => {
        const i = shares.findIndex((x) => x.documentId === where.documentId && x.userId === where.userId);
        if (i >= 0) shares.splice(i, 1);
        return { count: i >= 0 ? 1 : 0 };
      },
      findUniqueOrThrow: async ({ where }: { where: { documentId_userId: { documentId: string; userId: string } } }) => {
        const { documentId, userId } = where.documentId_userId;
        const s = shares.find((x) => x.documentId === documentId && x.userId === userId);
        if (!s) throw new Error("not found");
        return shareView(s);
      },
    },
  };
}
