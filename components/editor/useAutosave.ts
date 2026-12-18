"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { Autosaver, type AutosaveState } from "@/lib/editor/autosaver";
import type { TiptapDoc } from "@/lib/validation";

export function useAutosave(docId: string, initialVersion: number) {
  const [state, setState] = useState<AutosaveState>({ status: "saved", error: null, retryable: false });
  // Created once per mounted editor (the page keys DocumentEditor by doc id).
  const [saver] = useState(
    () =>
      new Autosaver<TiptapDoc>(
        (content, version) =>
          api<{ version: number }>(`/api/documents/${docId}`, {
            method: "PATCH",
            body: JSON.stringify({ content, version }),
          }),
        initialVersion,
        setState,
      ),
  );

  // Native "Leave site?" prompt on refresh, tab close, or external navigation.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saver.hasUnsavedChanges()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      saver.dispose();
    };
  }, [saver]);

  return { state, saver };
}
