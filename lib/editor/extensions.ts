import StarterKit from "@tiptap/starter-kit";

/**
 * The one TipTap schema for the app. Used by the browser editor, by server-side
 * content validation, and (Phase 4) by file import, so all three always agree.
 * Only the formatting in scope is enabled; anything else can't be created or stored.
 */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
    strike: false,
  }),
];
