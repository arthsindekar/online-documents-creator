import { describe, expect, it } from "vitest";
import { CONTENT_MAX_BYTES, tiptapDocSchema, titleSchema, updateDocumentSchema } from "@/lib/validation";

const doc = (...content: object[]) => ({ type: "doc", content });
const p = (text: string, marks?: object[]) => ({ type: "paragraph", content: [{ type: "text", text, ...(marks && { marks }) }] });

describe("titleSchema", () => {
  it("trims", () => expect(titleSchema.parse("  Plan  ")).toBe("Plan"));
  it("rejects empty and whitespace-only", () => {
    expect(titleSchema.safeParse("").success).toBe(false);
    expect(titleSchema.safeParse("   ").success).toBe(false);
  });
  it("allows exactly 200 characters, rejects 201", () => {
    expect(titleSchema.safeParse("x".repeat(200)).success).toBe(true);
    expect(titleSchema.safeParse("x".repeat(201)).success).toBe(false);
  });
});

describe("tiptapDocSchema", () => {
  it("accepts every format in scope", () => {
    const rich = doc(
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "H1" }] },
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "H3" }] },
      p("b", [{ type: "bold" }, { type: "italic" }, { type: "underline" }]),
      { type: "bulletList", content: [{ type: "listItem", content: [p("one")] }] },
      { type: "orderedList", content: [{ type: "listItem", content: [p("one")] }] },
    );
    expect(tiptapDocSchema.safeParse(rich).success).toBe(true);
  });

  it("accepts an empty document", () => {
    expect(tiptapDocSchema.safeParse(doc({ type: "paragraph" })).success).toBe(true);
  });

  it.each([
    ["a non-doc root", { type: "paragraph" }],
    ["an unknown node type", doc({ type: "iframe" })],
    ["a disabled extension (code block)", doc({ type: "codeBlock", content: [{ type: "text", text: "x" }] })],
    ["an unknown mark", doc(p("x", [{ type: "strike" }]))],
    ["invalid nesting (text directly in doc)", doc({ type: "text", text: "x" })],
    ["a heading level outside 1–3", doc({ type: "heading", attrs: { level: 6 }, content: [{ type: "text", text: "x" }] })],
  ])("rejects %s", (_label, value) => {
    expect(tiptapDocSchema.safeParse(value).success).toBe(false);
  });

  it("rejects content over the size cap", () => {
    const huge = doc(p("x".repeat(CONTENT_MAX_BYTES)));
    const result = tiptapDocSchema.safeParse(huge);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(/too large/);
  });
});

describe("updateDocumentSchema", () => {
  it("accepts a title-only rename without a version", () => {
    expect(updateDocumentSchema.safeParse({ title: "New" }).success).toBe(true);
  });
  it("accepts content with a version", () => {
    expect(updateDocumentSchema.safeParse({ content: doc(p("x")), version: 3 }).success).toBe(true);
  });
  it("requires a version with content", () => {
    const r = updateDocumentSchema.safeParse({ content: doc(p("x")) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["version"]);
  });
  it("rejects an empty update", () => {
    expect(updateDocumentSchema.safeParse({}).success).toBe(false);
  });
});
