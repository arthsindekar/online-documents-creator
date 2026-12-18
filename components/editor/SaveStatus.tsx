"use client";

import type { AutosaveState } from "@/lib/editor/autosaver";

export function SaveStatus({ state, onRetry }: { state: AutosaveState; onRetry: () => void }) {
  switch (state.status) {
    case "saved":
      return <Status className="text-stone-500">Saved</Status>;
    case "unsaved":
      return <Status className="text-stone-500">Unsaved changes</Status>;
    case "saving":
      return <Status className="text-stone-500">Saving…</Status>;
    case "error":
      return (
        <Status className="text-red-700">
          Couldn&apos;t save{state.error ? `: ${state.error.replace(/\.$/, "")}` : ""}.
          {state.retryable && (
            <>
              {" "}
              <button onClick={onRetry} className="font-medium underline underline-offset-2">
                Retry
              </button>
            </>
          )}
        </Status>
      );
    case "conflict":
      return <Status className="text-amber-700">Not saved: changed elsewhere</Status>;
    case "expired":
    case "no-access":
      // The banner under the header explains what happened and where to go.
      return <Status className="text-red-700">Not saved</Status>;
  }
}

function Status({ className, children }: { className: string; children: React.ReactNode }) {
  // role="status" so screen readers announce save progress and failures.
  return (
    <span role="status" aria-live="polite" className={`text-sm ${className}`}>
      {children}
    </span>
  );
}
