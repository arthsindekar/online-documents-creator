import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkDocxArchive } from "@/lib/docx-guard";
import { PayloadTooLargeError } from "@/lib/errors";
import { importFile, MAX_CONVERTED_HTML_CHARS } from "@/lib/import";

const fixture = (name: string) => new Uint8Array(readFileSync(path.join(import.meta.dirname, "fixtures", name)));
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("checkDocxArchive", () => {
  it("accepts real Word files", () => {
    expect(checkDocxArchive(fixture("sample.docx"))).toBe("ok");
    expect(checkDocxArchive(fixture("with-image.docx"))).toBe("ok");
  });

  it("flags a 104KB file that expands to 30MB", () => {
    const bomb = fixture("bomb.docx");
    expect(bomb.length).toBeLessThan(200 * 1024);
    expect(checkDocxArchive(bomb)).toBe("too-large");
  });

  it("doesn't trust the sizes the ZIP declares", () => {
    const bomb = fixture("bomb.docx");
    // Rewrite every central-directory entry to claim an uncompressed size of 100 bytes.
    const view = new DataView(bomb.buffer, bomb.byteOffset, bomb.byteLength);
    for (let i = 0; i < bomb.length - 4; i++) if (view.getUint32(i, true) === 0x02014b50) view.setUint32(i + 24, 100, true);
    expect(checkDocxArchive(bomb)).toBe("too-large");
  });

  it("calls a truncated archive corrupt rather than throwing", () => {
    expect(checkDocxArchive(fixture("sample.docx").slice(0, 300))).toBe("corrupt");
  });
});

describe("importFile with a decompression bomb", () => {
  it("rejects it with a clear 413 message, quickly", async () => {
    const started = performance.now();
    const err = await importFile({ name: "bomb.docx", type: DOCX, bytes: fixture("bomb.docx") }).catch((e) => e);
    const elapsed = performance.now() - started;
    expect(err).toBeInstanceOf(PayloadTooLargeError);
    expect(err.message).toBe("This .docx expands to too much data to import. Try splitting it into smaller files.");
    expect(elapsed).toBeLessThan(2000); // without the guard this ran out of memory after ~20s
  });
});

describe("converted output cap", () => {
  it("rejects Markdown whose HTML would exceed the cap, before parsing it", async () => {
    const markdown = "a\n\n".repeat(Math.ceil(MAX_CONVERTED_HTML_CHARS / 8)); // ~1.9MB → >5M chars of <p>a</p>
    const err = await importFile({ name: "big.md", type: "text/markdown", bytes: new TextEncoder().encode(markdown) }).catch((e) => e);
    expect(err).toBeInstanceOf(PayloadTooLargeError);
    expect(err.message).toMatch(/too much content/);
  });
});
