import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { editorExtensions } from "@/lib/editor/extensions";

const schema = getSchema(editorExtensions);
const HEADING_LEVELS = new Set([1, 2, 3]);

/** True if the JSON is a document the editor can load: known nodes and marks, valid nesting. */
export function isValidEditorDoc(json: unknown): boolean {
  try {
    const doc = Node.fromJSON(schema, json);
    doc.check(); // structure and marks; ProseMirror doesn't validate attribute values
    let valid = true;
    doc.descendants((node) => {
      if (node.type.name === "heading" && !HEADING_LEVELS.has(node.attrs.level)) valid = false;
      return valid;
    });
    return valid;
  } catch {
    return false;
  }
}
