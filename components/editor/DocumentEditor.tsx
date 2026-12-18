"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect } from "react";
import { SaveStatus } from "@/components/editor/SaveStatus";
import { TitleInput } from "@/components/editor/TitleInput";
import { Toolbar } from "@/components/editor/Toolbar";
import { useAutosave } from "@/components/editor/useAutosave";
import { ShareDialog } from "@/components/sharing/ShareDialog";
import { canEdit, canManage, type Role } from "@/lib/access";
import { editorExtensions } from "@/lib/editor/extensions";
import type { TiptapDoc } from "@/lib/validation";

type Props = {
  doc: { id: string; title: string; content: TiptapDoc; version: number; role: Role; ownerName: string };
};

export function DocumentEditor({ doc }: Props) {
  const router = useRouter();
  const editable = canEdit(doc.role);
  const { state, saver } = useAutosave(doc.id, doc.version);

  const editor = useEditor({
    extensions: editorExtensions,
    content: doc.content,
    editable,
    immediatelyRender: false, // required with SSR: the editor mounts on the client only
    editorProps: { attributes: { class: "tiptap-content", "aria-label": "Document content" } },
    onUpdate: ({ editor }) => saver.change(editor.getJSON() as TiptapDoc),
  });

  // Once saving can't succeed (signed out, access removed), stop accepting edits that would be lost.
  // The text stays selectable so it can still be copied.
  const cannotSave = state.status === "expired" || state.status === "no-access";
  useEffect(() => {
    if (cannotSave) editor?.setEditable(false);
  }, [cannotSave, editor]);

  // In-app navigation doesn't fire beforeunload, so save first, and only ask if that fails.
  async function goBack(e: MouseEvent<HTMLAnchorElement>) {
    if (!saver.hasUnsavedChanges()) return;
    e.preventDefault();
    const ok = await saver.flush();
    if (ok || window.confirm("Your latest changes couldn't be saved. Leave anyway?")) router.push("/docs");
  }

  function reloadAfterConflict() {
    saver.discard();
    window.location.reload();
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-2">
          <Link href="/docs" onClick={goBack} className="shrink-0 text-sm text-stone-600 hover:text-stone-900">
            ← All documents
          </Link>
          <TitleInput docId={doc.id} initialTitle={doc.title} editable={editable} />
          <div className="flex shrink-0 items-center gap-3">
            {editable && <SaveStatus state={state} onRetry={() => void saver.retry()} />}
            {canManage(doc.role) ? (
              <ShareDialog docId={doc.id} ownerName={doc.ownerName} />
            ) : (
              <AccessSummary ownerName={doc.ownerName} editable={editable} />
            )}
          </div>
        </div>
        {editable && !cannotSave && editor && (
          <div className="mx-auto max-w-4xl px-4 pb-2">
            <Toolbar editor={editor} />
          </div>
        )}
      </header>

      {state.status === "conflict" && (
        <div role="alert" className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-amber-900">
            <span>
              Someone else saved this document after you opened it, so your latest changes weren&apos;t saved. Copy
              anything you want to keep, then reload to get their version.
            </span>
            <button onClick={reloadAfterConflict} className="rounded-md bg-amber-900 px-3 py-1 font-medium text-white">
              Reload
            </button>
          </div>
        </div>
      )}

      {state.status === "expired" && (
        <StoppedBanner>
          Session expired,{" "}
          <Link href="/login" className="font-medium underline underline-offset-2">
            log in again
          </Link>
          . Your latest changes weren&apos;t saved; copy anything you want to keep first.
        </StoppedBanner>
      )}
      {state.status === "no-access" && (
        <StoppedBanner>
          You no longer have access to this document, so your latest changes weren&apos;t saved.{" "}
          <Link href="/docs" className="font-medium underline underline-offset-2">
            Back to documents
          </Link>
        </StoppedBanner>
      )}

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <div className="min-h-[60vh] rounded-lg border border-stone-200 bg-white px-8 py-6 shadow-sm sm:px-12">
          {editor ? (
            <EditorContent editor={editor} />
          ) : (
            <p className="text-sm text-stone-400">Loading editor…</p>
          )}
        </div>
      </main>
    </div>
  );
}

function StoppedBanner({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="border-b border-red-200 bg-red-50">
      <p className="mx-auto max-w-4xl px-4 py-2 text-sm text-red-900">{children}</p>
    </div>
  );
}

/** What a non-owner sees instead of the Share button: who owns it and what they can do. */
function AccessSummary({ ownerName, editable }: { ownerName: string; editable: boolean }) {
  return (
    <>
      <span className="text-xs text-stone-500">Owner: {ownerName}</span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
          editable ? "bg-sky-50 text-sky-700 ring-sky-200" : "bg-stone-100 text-stone-700 ring-stone-200"
        }`}
      >
        {editable ? "Can edit" : "View only"}
      </span>
    </>
  );
}
