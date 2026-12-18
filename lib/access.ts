// ALL permission rules live here. Routes, services and components never inline these checks.
// Pure functions over already-loaded data, so they are unit-testable without a database.

export type Role = "OWNER" | "EDITOR" | "VIEWER";

export type AccessSubject = {
  ownerId: string;
  shares: { userId: string; role: "EDITOR" | "VIEWER" }[];
};

export function getRole(userId: string, doc: AccessSubject): Role | null {
  if (doc.ownerId === userId) return "OWNER";
  return doc.shares.find((s) => s.userId === userId)?.role ?? null;
}

export function canView(role: Role | null): boolean {
  return role !== null;
}

export function canEdit(role: Role | null): boolean {
  return role === "OWNER" || role === "EDITOR";
}

/** Share, unshare, delete. */
export function canManage(role: Role | null): boolean {
  return role === "OWNER";
}
