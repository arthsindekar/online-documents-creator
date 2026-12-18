"use client";

import { useEditorState, type Editor } from "@tiptap/react";

type Item = {
  label: string;
  shortcut: string; // "Mod" becomes ⌘ or Ctrl
  display: React.ReactNode;
  isActive: (e: Editor) => boolean;
  run: (e: Editor) => void;
};

const headings: Item[] = ([1, 2, 3] as const).map((level) => ({
  label: `Heading ${level}`,
  shortcut: `Mod+Alt+${level}`,
  display: `H${level}`,
  isActive: (e) => e.isActive("heading", { level }),
  run: (e) => e.chain().focus().toggleHeading({ level }).run(),
}));

const GROUPS: Item[][] = [
  [
    { label: "Bold", shortcut: "Mod+B", display: <b>B</b>, isActive: (e) => e.isActive("bold"), run: (e) => e.chain().focus().toggleBold().run() },
    { label: "Italic", shortcut: "Mod+I", display: <i>I</i>, isActive: (e) => e.isActive("italic"), run: (e) => e.chain().focus().toggleItalic().run() },
    { label: "Underline", shortcut: "Mod+U", display: <u>U</u>, isActive: (e) => e.isActive("underline"), run: (e) => e.chain().focus().toggleUnderline().run() },
  ],
  headings,
  [
    { label: "Bullet list", shortcut: "Mod+Shift+8", display: "• List", isActive: (e) => e.isActive("bulletList"), run: (e) => e.chain().focus().toggleBulletList().run() },
    { label: "Numbered list", shortcut: "Mod+Shift+7", display: "1. List", isActive: (e) => e.isActive("orderedList"), run: (e) => e.chain().focus().toggleOrderedList().run() },
  ],
];

export function Toolbar({ editor }: { editor: Editor }) {
  // Re-renders only when an active state changes, not on every keystroke.
  const active = useEditorState({
    editor,
    selector: ({ editor }) => GROUPS.map((group) => group.map((item) => item.isActive(editor))),
  });
  const mod = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-1">
      {GROUPS.map((group, g) => (
        <div key={g} className="flex items-center gap-1 border-stone-200 pr-1 not-last:border-r">
          {group.map((item, i) => (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              aria-pressed={active[g][i]}
              title={`${item.label} (${item.shortcut.replace("Mod", mod)})`}
              // Keep the editor's selection when the button is clicked.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => item.run(editor)}
              className="min-w-8 rounded px-2 py-1 text-sm text-stone-700 hover:bg-stone-100 aria-pressed:bg-stone-900 aria-pressed:text-white"
            >
              {item.display}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
