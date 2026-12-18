"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { checkImportFile, IMPORT_ACCEPT, IMPORT_MAX_LABEL, IMPORT_TYPES_LABEL } from "@/lib/import-rules";

export function ImportButton() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<string | null>(null); // file name being imported
  const [error, setError] = useState<string | null>(null);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again after an error
    if (!file) return;

    // Fast feedback; the server enforces the same rules.
    const check = checkImportFile(file);
    if (!check.ok) {
      setError(check.message);
      return;
    }

    setError(null);
    setPending(file.name);
    try {
      const body = new FormData();
      body.append("file", file);
      const { document } = await api<{ document: { id: string } }>("/api/documents/import", { method: "POST", body });
      router.push(`/docs/${document.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Import failed. Please try again.");
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input ref={input} type="file" accept={IMPORT_ACCEPT} onChange={onChange} className="sr-only" tabIndex={-1} aria-hidden />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending !== null}
        aria-describedby="import-help"
        className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-60"
      >
        {pending ? "Importing…" : "Import file"}
      </button>
      <p id="import-help" className="text-xs text-stone-500">
        {IMPORT_TYPES_LABEL} · up to {IMPORT_MAX_LABEL}
      </p>
      {pending && (
        <p role="status" className="max-w-64 truncate text-xs text-stone-600">
          Importing {pending}…
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-72 text-right text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
