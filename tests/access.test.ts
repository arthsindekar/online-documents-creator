import { describe, expect, it } from "vitest";
import { canEdit, canManage, canView, getRole, type AccessSubject } from "@/lib/access";

const doc: AccessSubject = {
  ownerId: "owner",
  shares: [
    { userId: "editor", role: "EDITOR" },
    { userId: "viewer", role: "VIEWER" },
  ],
};

describe("getRole", () => {
  it.each([
    ["owner", "OWNER"],
    ["editor", "EDITOR"],
    ["viewer", "VIEWER"],
    ["stranger", null],
  ])("%s → %s", (userId, role) => {
    expect(getRole(userId, doc)).toBe(role);
  });

  it("ownership wins even if a stray share row exists for the owner", () => {
    expect(getRole("owner", { ownerId: "owner", shares: [{ userId: "owner", role: "VIEWER" }] })).toBe("OWNER");
  });
});

describe("permission matrix", () => {
  // [user, view, edit, manage]
  it.each([
    ["owner", true, true, true],
    ["editor", true, true, false],
    ["viewer", true, false, false],
    ["stranger", false, false, false],
  ] as const)("%s: view=%s edit=%s manage=%s", (userId, view, edit, manage) => {
    const role = getRole(userId, doc);
    expect(canView(role)).toBe(view);
    expect(canEdit(role)).toBe(edit);
    expect(canManage(role)).toBe(manage);
  });
});
