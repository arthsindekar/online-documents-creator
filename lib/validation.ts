import { z } from "zod";
import { isValidEditorDoc } from "@/lib/editor/schema";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---- Documents ----

export const TITLE_MAX = 200;
// Every save sends the whole document, and Vercel caps request bodies at ~4.5MB.
// Imports are held to the same cap, so an imported doc can always be saved again.
export const CONTENT_MAX_BYTES = 4_000_000;

/**
 * Postgres rejects NUL (\u0000) in text and jsonb, so a stray one (pasted, or from an
 * imported file) used to turn a save into a 500. Strip it before any other check.
 */
export function stripNul(s: string): string {
  return s.replaceAll("\u0000", "");
}

function stripNulDeep(value: unknown): unknown {
  if (typeof value === "string") return stripNul(value);
  if (Array.isArray(value)) return value.map(stripNulDeep);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [stripNul(k), stripNulDeep(v)]));
  }
  return value;
}

export const titleSchema = z
  .string()
  .transform(stripNul)
  .pipe(
    z
      .string()
      .trim()
      .min(1, "Title can't be empty")
      .max(TITLE_MAX, `Title must be ${TITLE_MAX} characters or fewer`),
  );

/**
 * zod checks the outer shape and size; the full tree is checked against the editor's own
 * schema, so nothing gets stored that would fail to load in the editor later.
 */
export const tiptapDocSchema = z.preprocess(
  stripNulDeep,
  z
    .looseObject({
      type: z.literal("doc"),
      content: z.array(z.looseObject({ type: z.string() })).optional(),
    })
    .refine((doc) => new TextEncoder().encode(JSON.stringify(doc)).length <= CONTENT_MAX_BYTES, {
      message: "Document is too large to save",
    })
    .refine(isValidEditorDoc, { message: "Document contains unsupported content" }),
);
export type TiptapDoc = z.infer<typeof tiptapDocSchema>;

export const createDocumentSchema = z.object({ title: titleSchema.optional() });

/**
 * Title and content are saved independently: renaming doesn't touch `version`,
 * so a rename never conflicts with an autosave from the same tab.
 * Content saves must send the version they were based on.
 */
export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    content: tiptapDocSchema.optional(),
    version: z.number().int().nonnegative().optional(),
  })
  .refine((v) => v.title !== undefined || v.content !== undefined, {
    message: "Nothing to update",
  })
  .refine((v) => v.content === undefined || v.version !== undefined, {
    message: "version is required when saving content",
    path: ["version"],
  });
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;

export const documentIdSchema = z.string().min(1).max(64);

// ---- Import ----

export const importFormSchema = z.object({
  file: z.instanceof(File, { message: "Choose a file to import" }),
});

// ---- Sharing ----

export const shareRoleSchema = z.enum(["VIEWER", "EDITOR"], { message: "Role must be Viewer or Editor" });
export type ShareRole = z.infer<typeof shareRoleSchema>;

export const addShareSchema = z.object({ email: emailSchema, role: shareRoleSchema });
export const updateShareSchema = z.object({ role: shareRoleSchema });
export const userIdSchema = z.string().min(1).max(64);
