import { describe, expect, it } from "vitest";
import { checkImportFile, IMPORT_MAX_BYTES } from "@/lib/import-rules";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const f = (name: string, type: string, size = 10) => ({ name, type, size });

describe("checkImportFile", () => {
  it.each([
    ["notes.txt", "text/plain", "txt"],
    ["README.md", "text/markdown", "md"],
    ["README.md", "", "md"], // Safari/macOS often sends no type for .md
    ["notes.MARKDOWN", "text/plain", "md"],
    ["plan.docx", DOCX, "docx"],
    ["plan.DOCX", "application/octet-stream", "docx"],
  ])("accepts %s (%s) as %s", (name, type, kind) => {
    expect(checkImportFile(f(name, type))).toEqual({ ok: true, kind });
  });

  it.each([
    ["photo.png", "image/png"],
    ["legacy.doc", "application/msword"],
    ["notes", "text/plain"], // no extension
    ["notes.txt", "image/png"], // extension and MIME disagree
    ["plan.docx", "text/html"],
    ["page.html", "text/html"],
  ])("rejects %s (%s) as an unsupported type", (name, type) => {
    expect(checkImportFile(f(name, type))).toMatchObject({ ok: false, reason: "type" });
  });

  it("rejects empty files", () => {
    expect(checkImportFile(f("a.txt", "text/plain", 0))).toMatchObject({ ok: false, reason: "empty" });
  });

  it("allows exactly 4MB, rejects one byte more", () => {
    expect(checkImportFile(f("a.txt", "text/plain", IMPORT_MAX_BYTES)).ok).toBe(true);
    expect(checkImportFile(f("a.txt", "text/plain", IMPORT_MAX_BYTES + 1))).toMatchObject({ ok: false, reason: "size" });
  });
});

describe("dotfiles", () => {
  it('treats ".txt" (a dotfile) as having no extension', () => {
    expect(checkImportFile(f(".txt", "text/plain"))).toMatchObject({ ok: false, reason: "type" });
  });
});
