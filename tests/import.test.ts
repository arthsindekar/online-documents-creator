import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PayloadTooLargeError, UnprocessableError, UnsupportedMediaTypeError, ValidationError } from "@/lib/errors";
import { importFile, titleFromFilename, txtToDoc } from "@/lib/import";
import { tiptapDocSchema, type TiptapDoc } from "@/lib/validation";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const enc = (s: string) => new TextEncoder().encode(s);
const fixture = (name: string) => new Uint8Array(readFileSync(path.join(import.meta.dirname, "fixtures", name)));
const sampleDocx = fixture("sample.docx");

type N = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string }[]; content?: N[] };
const blocks = (doc: TiptapDoc) => (doc.content ?? []) as N[];
const textOf = (n: N): string => n.text ?? (n.content ?? []).map(textOf).join("");
const marksOn = (doc: TiptapDoc, text: string) => {
  const find = (n: N): N | undefined => (n.text === text ? n : (n.content ?? []).map(find).find(Boolean));
  return blocks(doc).map(find).find(Boolean)?.marks?.map((m) => m.type) ?? [];
};

describe("titleFromFilename", () => {
  it.each([
    ["Q4 plan.docx", "Q4 plan"],
    ["notes.final.md", "notes.final"],
    ["  spaced  .txt", "spaced"],
    ["   .txt", "Untitled document"], // name is only whitespace
    ["bad\u0000name.md", "badname"], // Postgres can't store NUL
  ])("%s → %s", (name, title) => expect(titleFromFilename(name)).toBe(title));

  it("caps the title at 200 characters", () => {
    expect(titleFromFilename(`${"x".repeat(300)}.txt`)).toHaveLength(200);
  });
});

describe(".txt", () => {
  it("makes one paragraph per line and keeps blank lines", () => {
    const doc = txtToDoc("first\n\nthird\n");
    expect(blocks(doc)).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "first" }] },
      { type: "paragraph" },
      { type: "paragraph", content: [{ type: "text", text: "third" }] },
    ]);
  });

  it("handles Windows and old Mac line endings", () => {
    expect(blocks(txtToDoc("a\r\nb\rc")).map(textOf)).toEqual(["a", "b", "c"]);
  });

  it("strips a UTF-8 BOM and keeps non-ASCII text", async () => {
    const { content } = await importFile({ name: "a.txt", type: "text/plain", bytes: enc("\uFEFFCafé — 日本") });
    expect(textOf(blocks(content)[0])).toBe("Café — 日本");
  });

  it("treats markdown syntax in a .txt as plain text", async () => {
    const { content } = await importFile({ name: "a.txt", type: "text/plain", bytes: enc("# not a heading") });
    expect(blocks(content)[0]).toMatchObject({ type: "paragraph" });
  });

  it("rejects invalid UTF-8 and binary data", async () => {
    await expect(importFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([0xff, 0xfe, 0xfd]) })).rejects.toBeInstanceOf(UnprocessableError);
    await expect(importFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([0x61, 0x00, 0x62]) })).rejects.toBeInstanceOf(UnprocessableError);
  });
});

describe(".md", () => {
  const md = [
    "# Title",
    "## Sub",
    "### Third",
    "#### Too deep",
    "",
    "Some **bold**, *italic* and <u>underlined</u> text.",
    "",
    "- one",
    "- two",
    "",
    "1. first",
    "2. second",
    "",
    "<script>alert(1)</script><img src=x onerror=alert(1)>",
  ].join("\n");

  it("keeps headings 1–3, marks and both list types", async () => {
    const { content } = await importFile({ name: "a.md", type: "text/markdown", bytes: enc(md) });
    const types = blocks(content).map((b) => (b.type === "heading" ? `h${b.attrs?.level}` : b.type));
    expect(types.slice(0, 3)).toEqual(["h1", "h2", "h3"]);
    expect(types).toContain("bulletList");
    expect(types).toContain("orderedList");
    expect(marksOn(content, "bold")).toEqual(["bold"]);
    expect(marksOn(content, "italic")).toEqual(["italic"]);
    expect(marksOn(content, "underlined")).toEqual(["underline"]);
  });

  it("turns h4+ into a paragraph without losing the text", async () => {
    const { content } = await importFile({ name: "a.md", type: "text/markdown", bytes: enc(md) });
    expect(blocks(content)[3]).toMatchObject({ type: "paragraph", content: [{ text: "Too deep" }] });
  });

  it("drops scripts and images", async () => {
    const { content } = await importFile({ name: "a.md", type: "text/markdown", bytes: enc(md) });
    const json = JSON.stringify(content);
    expect(json).not.toMatch(/script|alert|img|onerror/);
  });

  it("produces content the editor accepts", async () => {
    const { content } = await importFile({ name: "a.md", type: "", bytes: enc(md) });
    expect(tiptapDocSchema.safeParse(content).success).toBe(true);
  });
});

describe(".docx", () => {
  it("imports headings, bold, italic, underline and lists from a real Word file", async () => {
    const { title, content } = await importFile({ name: "Quarterly plan.docx", type: DOCX, bytes: sampleDocx });
    expect(title).toBe("Quarterly plan");
    const types = blocks(content).map((b) => (b.type === "heading" ? `h${b.attrs?.level}` : b.type));
    expect(types).toEqual(["h1", "paragraph", "h2", "bulletList", "orderedList", "paragraph"]);
    expect(marksOn(content, "Bold")).toEqual(["bold"]);
    expect(marksOn(content, "italic")).toEqual(["italic"]);
    expect(marksOn(content, "underlined")).toEqual(["underline"]);
    expect(textOf(blocks(content)[3])).toBe("Ship importShip sharing");
    expect(textOf(blocks(content)[5])).toBe("Deep heading"); // h4 → paragraph
  });

  it("rejects a corrupt .docx (not a ZIP)", async () => {
    await expect(importFile({ name: "bad.docx", type: DOCX, bytes: enc("definitely not a zip") })).rejects.toBeInstanceOf(UnprocessableError);
  });

  it("rejects a ZIP that isn't a Word document", async () => {
    const truncated = sampleDocx.slice(0, 200); // valid ZIP header, broken archive
    await expect(importFile({ name: "bad.docx", type: DOCX, bytes: truncated })).rejects.toBeInstanceOf(UnprocessableError);
  });
});

describe("fixture files", () => {
  const kinds = (doc: TiptapDoc) => blocks(doc).map((b) => (b.type === "heading" ? `h${b.attrs?.level}` : b.type));

  it("sample.md: headings, marks and lists survive", async () => {
    const { title, content } = await importFile({ name: "sample.md", type: "text/markdown", bytes: fixture("sample.md") });
    expect(title).toBe("sample");
    expect(kinds(content)).toEqual(["h1", "paragraph", "h2", "bulletList", "h3", "orderedList", "paragraph", "paragraph"]);
    expect(marksOn(content, "2.0")).toEqual(["bold"]);
    expect(marksOn(content, "today")).toEqual(["italic"]);
    expect(marksOn(content, "underlined")).toEqual(["underline"]);
    expect(marksOn(content, "Import file")).toEqual(["bold"]); // bold inside a list item
    expect(textOf(blocks(content)[6])).toBe("Footnote"); // h4 kept as text
  });

  it("sample.txt (Windows line endings): one paragraph per line, blank lines kept", async () => {
    const { content } = await importFile({ name: "sample.txt", type: "text/plain", bytes: fixture("sample.txt") });
    expect(blocks(content).map((b) => textOf(b))).toEqual([
      "Meeting notes",
      "",
      "Attendees: Alice, Bob",
      "",
      "",
      "Action items follow two blank lines.",
    ]);
  });

  it("with-image.docx: the image is dropped but all surrounding text and formatting import", async () => {
    const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const { content } = await importFile({ name: "with-image.docx", type: DOCX, bytes: fixture("with-image.docx") });
    // The image's spot collapses to a single space, as in any HTML rendering.
    expect(blocks(content).map(textOf)).toEqual(["Text before the image.", "Inline: bold after", "Text after the image."]);
    const runs = (blocks(content)[1].content ?? []) as N[];
    expect(runs.find((r) => r.text?.includes("bold after"))?.marks?.map((m) => m.type)).toEqual(["bold"]);
    const json = JSON.stringify(content);
    expect(json).not.toMatch(/"type":"image"|data:image|base64/);
    expect(tiptapDocSchema.safeParse(content).success).toBe(true);
  });
});

describe("importFile validation", () => {
  it("rejects unsupported types with 415", async () => {
    await expect(importFile({ name: "a.pdf", type: "application/pdf", bytes: enc("x") })).rejects.toBeInstanceOf(UnsupportedMediaTypeError);
  });
  it("rejects empty files with 400", async () => {
    await expect(importFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array() })).rejects.toBeInstanceOf(ValidationError);
  });
  it("rejects files over 4MB with 413", async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1).fill(0x61);
    await expect(importFile({ name: "a.txt", type: "text/plain", bytes: big })).rejects.toBeInstanceOf(PayloadTooLargeError);
  });
  it("rejects a file whose converted document would be too large to save", async () => {
    // ~3.9MB of single-character lines becomes far more than 4MB of TipTap JSON.
    const lines = enc("a\n".repeat(1_900_000));
    await expect(importFile({ name: "a.txt", type: "text/plain", bytes: lines })).rejects.toBeInstanceOf(PayloadTooLargeError);
  });
});
