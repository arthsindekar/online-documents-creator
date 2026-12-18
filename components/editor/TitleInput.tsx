"use client";

import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { TITLE_MAX, titleSchema } from "@/lib/validation";

type Props = { docId: string; initialTitle: string; editable: boolean };

export function TitleInput({ docId, initialTitle, editable }: Props) {
  const [value, setValue] = useState(initialTitle);
  const [saved, setSaved] = useState(initialTitle);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const cancelled = useRef(false);

  if (!editable) {
    return <h1 className="min-w-0 flex-1 truncate px-2 py-1 text-xl font-semibold">{saved}</h1>;
  }

  async function commit() {
    if (cancelled.current) {
      // Escape: discard the edit instead of saving it.
      cancelled.current = false;
      setValue(saved);
      setError(null);
      return;
    }
    const parsed = titleSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const title = parsed.data;
    setValue(title);
    setError(null);
    if (title === saved) return;
    setPending(true);
    try {
      await api(`/api/documents/${docId}`, { method: "PATCH", body: JSON.stringify({ title }) });
      setSaved(title);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't rename the document");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        aria-label="Document title"
        aria-invalid={error !== null}
        aria-describedby={error ? "title-error" : undefined}
        value={value}
        maxLength={TITLE_MAX}
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        className="w-full truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold outline-none hover:border-stone-200 focus:border-stone-400 focus:bg-white aria-invalid:border-red-400"
      />
      {error && (
        <p id="title-error" role="alert" className="px-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
