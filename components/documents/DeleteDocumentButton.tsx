"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";

export function DeleteDocumentButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete "${title}"? This can't be undone, and people it's shared with lose access.`)) return;
    setPending(true);
    try {
      await api(`/api/documents/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : "Couldn't delete the document");
      setPending(false);
    }
  }

  return (
    <button
      onClick={remove}
      disabled={pending}
      aria-label={`Delete ${title}`}
      className="rounded px-2 py-1 text-xs text-stone-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
