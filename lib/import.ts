// Pure file → TipTap JSON conversion. No HTTP, no database: testable with plain bytes.
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import { marked } from "marked";
import { checkDocxArchive } from "@/lib/docx-guard";
import { EMPTY_DOC } from "@/lib/editor/empty-doc";
import { editorExtensions } from "@/lib/editor/extensions";
import { PayloadTooLargeError, UnprocessableError, UnsupportedMediaTypeError, ValidationError } from "@/lib/errors";
import { checkImportFile, extensionOf, type ImportKind } from "@/lib/import-rules";
import { stripNul, TITLE_MAX, tiptapDocSchema, type TiptapDoc } from "@/lib/validation";

export type ImportInput = { name: string; type: string; bytes: Uint8Array };

// Converted HTML above this can't fit the 4MB document limit anyway; stop before parsing it.
export const MAX_CONVERTED_HTML_CHARS = 5_000_000;
const TOO_MUCH_CONTENT = "This file has too much content to import as one document.";
export type ImportResult = { title: string; content: TiptapDoc };

export async function importFile(file: ImportInput): Promise<ImportResult> {
  const check = checkImportFile({ name: file.name, type: file.type, size: file.bytes.byteLength });
  if (!check.ok) {
    if (check.reason === "type") throw new UnsupportedMediaTypeError(check.message);
    if (check.reason === "size") throw new PayloadTooLargeError(check.message);
    throw new ValidationError(check.message);
  }

  const content = await convert(check.kind, file.bytes);

  // Same rules as saving from the editor, so an imported doc can always be edited and saved.
  const parsed = tiptapDocSchema.safeParse(content);
  if (!parsed.success) {
    throw new PayloadTooLargeError(TOO_MUCH_CONTENT);
  }
  return { title: titleFromFilename(file.name), content: parsed.data };
}

async function convert(kind: ImportKind, bytes: Uint8Array): Promise<TiptapDoc> {
  switch (kind) {
    case "txt":
      return txtToDoc(decodeText(bytes));
    case "md":
      return htmlToDoc(markdownToHtml(decodeText(bytes)));
    case "docx":
      return htmlToDoc(await docxToHtml(bytes));
  }
}

/** "Q4 plan.final.docx" → "Q4 plan.final". Falls back to "Untitled document". */
export function titleFromFilename(name: string): string {
  const ext = extensionOf(name);
  const base = stripNul(ext ? name.slice(0, -ext.length) : name).trim();
  return base.slice(0, TITLE_MAX).trim() || "Untitled document";
}

/** One paragraph per line; blank lines become empty paragraphs. */
export function txtToDoc(text: string): TiptapDoc {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === "") lines.pop(); // a trailing newline isn't an extra blank line
  if (lines.length === 0) return EMPTY_DOC;
  return {
    type: "doc",
    content: lines.map((line) =>
      line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] },
    ),
  };
}

export function markdownToHtml(markdown: string): string {
  return marked.parse(markdown, { async: false, gfm: true });
}

export async function docxToHtml(bytes: Uint8Array): Promise<string> {
  if (!isZip(bytes)) throw new UnprocessableError("This .docx file is damaged or isn't a real Word document.");
  const archive = checkDocxArchive(bytes);
  if (archive === "too-large") {
    throw new PayloadTooLargeError("This .docx expands to too much data to import. Try splitting it into smaller files.");
  }
  if (archive === "corrupt") throw new UnprocessableError("This .docx file is damaged or isn't a real Word document.");
  try {
    const { value } = await mammoth.convertToHtml(
      { buffer: Buffer.from(bytes) },
      {
        styleMap: ["u => u"], // mammoth drops underline unless mapped
        // Images aren't supported by the editor; skip decoding them entirely.
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    return value;
  } catch {
    throw new UnprocessableError("This .docx file is damaged or isn't a real Word document.");
  }
}

/**
 * HTML → TipTap JSON using the editor's own extensions. Anything the editor doesn't
 * support (scripts, images, tables, links, h4–h6…) is dropped or reduced to plain text.
 */
export function htmlToDoc(html: string): TiptapDoc {
  if (html.length > MAX_CONVERTED_HTML_CHARS) throw new PayloadTooLargeError(TOO_MUCH_CONTENT);
  const json = generateJSON(html, editorExtensions) as TiptapDoc;
  return json.content?.length ? json : EMPTY_DOC;
}

/** Strict UTF-8 (BOM stripped). Rejects binary data renamed to .txt / .md. */
export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new UnprocessableError("Couldn't read this file as text. Save it as UTF-8 and try again.");
  }
  if (text.includes("\u0000")) {
    throw new UnprocessableError("This doesn't look like a text file.");
  }
  return text;
}

function isZip(bytes: Uint8Array): boolean {
  // .docx is a ZIP archive: "PK\x03\x04"
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}
