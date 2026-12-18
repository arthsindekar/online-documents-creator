// Import limits and accepted types. No heavy imports here: the client uses this for
// instant feedback, and the server enforces the same rules in lib/import.ts.

export const IMPORT_MAX_BYTES = 4 * 1024 * 1024; // under Vercel's ~4.5MB request body limit
export const IMPORT_MAX_LABEL = "4 MB";

export type ImportKind = "txt" | "md" | "docx";

// Browsers often send no MIME type, or a generic one, for .md and .docx, so those are
// accepted alongside the specific types. The server also checks the bytes themselves.
const GENERIC_MIME = ["", "application/octet-stream"];

export const IMPORT_TYPES: Record<string, { kind: ImportKind; mimes: string[] }> = {
  ".txt": { kind: "txt", mimes: ["text/plain", ...GENERIC_MIME] },
  ".md": { kind: "md", mimes: ["text/markdown", "text/x-markdown", "text/plain", ...GENERIC_MIME] },
  ".markdown": { kind: "md", mimes: ["text/markdown", "text/x-markdown", "text/plain", ...GENERIC_MIME] },
  ".docx": {
    kind: "docx",
    mimes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip", ...GENERIC_MIME],
  },
};

export const IMPORT_ACCEPT = Object.keys(IMPORT_TYPES).join(",");
export const IMPORT_TYPES_LABEL = ".txt, .md, .docx";

export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(dot).toLowerCase() : "";
}

export type ImportCheck = { ok: true; kind: ImportKind } | { ok: false; reason: "type" | "empty" | "size"; message: string };

/** Checks name, MIME type and size. Shared by the browser and the server. */
export function checkImportFile(file: { name: string; type: string; size: number }): ImportCheck {
  const rule = IMPORT_TYPES[extensionOf(file.name)];
  if (!rule || !rule.mimes.includes(file.type.toLowerCase())) {
    return { ok: false, reason: "type", message: "Unsupported file type. Use a .txt, .md or .docx file." };
  }
  if (file.size === 0) return { ok: false, reason: "empty", message: "That file is empty." };
  if (file.size > IMPORT_MAX_BYTES) {
    return { ok: false, reason: "size", message: `That file is larger than ${IMPORT_MAX_LABEL}.` };
  }
  return { ok: true, kind: rule.kind };
}
