"use client";

import { useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { ShareView } from "@/lib/services/shares";
import type { ShareRole } from "@/lib/validation";

const ROLE_LABEL: Record<ShareRole, string> = { VIEWER: "Viewer", EDITOR: "Editor" };
type Existing = { userId: string; name: string; role: ShareRole };

function messageOf(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Please try again.";
  const fieldMessage = err.fields && Object.values(err.fields)[0]?.[0];
  return fieldMessage ?? err.message;
}

export function ShareDialog({ docId, ownerName }: { docId: string; ownerName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<ShareView[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("VIEWER");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [existing, setExisting] = useState<Existing | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ userId: string; message: string } | null>(null);

  function clearMessages() {
    setFormError(null);
    setExisting(null);
    setNotice(null);
    setRowError(null);
  }

  async function open() {
    clearMessages();
    setLoadError(null);
    dialog.current?.showModal();
    try {
      const { shares } = await api<{ shares: ShareView[] }>(`/api/documents/${docId}/shares`);
      setShares(shares);
    } catch (err) {
      setLoadError(messageOf(err));
    }
  }

  async function share(e: FormEvent) {
    e.preventDefault();
    clearMessages();
    setSubmitting(true);
    try {
      const { share } = await api<{ share: ShareView }>(`/api/documents/${docId}/shares`, {
        method: "POST",
        body: JSON.stringify({ email, role }),
      });
      setShares((prev) => [...(prev ?? []), share]);
      setEmail("");
      setNotice(`Shared with ${share.name} as ${ROLE_LABEL[share.role]}.`);
    } catch (err) {
      setFormError(messageOf(err));
      if (err instanceof ApiError && err.code === "ALREADY_SHARED") setExisting(err.details?.share as Existing);
    } finally {
      setSubmitting(false);
    }
  }

  async function changeRole(userId: string, newRole: ShareRole) {
    clearMessages();
    setBusyUser(userId);
    try {
      const { share } = await api<{ share: ShareView }>(`/api/documents/${docId}/shares/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole }),
      });
      setShares((prev) => prev?.map((s) => (s.userId === userId ? share : s)) ?? null);
      setNotice(`${share.name} is now ${ROLE_LABEL[share.role] === "Editor" ? "an Editor" : "a Viewer"}.`);
    } catch (err) {
      setRowError({ userId, message: messageOf(err) });
    } finally {
      setBusyUser(null);
    }
  }

  async function remove(target: ShareView) {
    clearMessages();
    setBusyUser(target.userId);
    try {
      await api(`/api/documents/${docId}/shares/${target.userId}`, { method: "DELETE" });
      setShares((prev) => prev?.filter((s) => s.userId !== target.userId) ?? null);
      setNotice(`${target.name} no longer has access.`);
    } catch (err) {
      setRowError({ userId: target.userId, message: messageOf(err) });
    } finally {
      setBusyUser(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-800"
      >
        Share
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="share-title"
        className="m-auto w-full max-w-lg rounded-xl border border-stone-200 p-0 shadow-xl backdrop:bg-stone-900/30"
      >
        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between">
            <h2 id="share-title" className="text-lg font-semibold">
              Share document
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              className="rounded px-2 text-xl leading-none text-stone-500 hover:bg-stone-100"
            >
              ×
            </button>
          </div>

          <form onSubmit={share} className="space-y-2" noValidate>
            <label htmlFor="share-email" className="text-sm font-medium">
              Add people by email
            </label>
            <div className="flex gap-2">
              <input
                id="share-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@demo.com"
                autoComplete="off"
                required
                aria-invalid={formError !== null}
                aria-describedby={formError ? "share-error" : undefined}
                className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200"
              />
              <select
                aria-label="Role"
                value={role}
                onChange={(e) => setRole(e.target.value as ShareRole)}
                className="rounded-md border border-stone-300 bg-white px-2 text-sm"
              >
                <option value="VIEWER">Viewer</option>
                <option value="EDITOR">Editor</option>
              </select>
              <button
                type="submit"
                disabled={submitting || email.trim() === ""}
                className="rounded-md bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {submitting ? "Sharing…" : "Share"}
              </button>
            </div>

            {formError && (
              <div id="share-error" role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
                {formError}
                {existing && existing.role !== role && (
                  <button
                    type="button"
                    onClick={() => changeRole(existing.userId, role)}
                    className="ml-2 font-medium underline underline-offset-2"
                  >
                    Change to {ROLE_LABEL[role]} instead
                  </button>
                )}
              </div>
            )}
            {notice && (
              <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {notice}
              </p>
            )}
          </form>

          <section aria-labelledby="access-heading" className="space-y-2">
            <h3 id="access-heading" className="text-sm font-medium">
              People with access
            </h3>
            {loadError ? (
              <p role="alert" className="text-sm text-red-700">
                {loadError}
              </p>
            ) : shares === null ? (
              <p className="text-sm text-stone-500">Loading…</p>
            ) : (
              <ul className="divide-y divide-stone-100 rounded-md border border-stone-200">
                <li className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>
                    {ownerName} <span className="text-stone-500">(you)</span>
                  </span>
                  <span className="text-stone-500">Owner</span>
                </li>
                {shares.map((s) => (
                  <li key={s.userId} className="px-3 py-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate">{s.name}</p>
                        <p className="truncate text-xs text-stone-500">{s.email}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <select
                          aria-label={`Role for ${s.name}`}
                          value={s.role}
                          disabled={busyUser === s.userId}
                          onChange={(e) => changeRole(s.userId, e.target.value as ShareRole)}
                          className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm disabled:opacity-50"
                        >
                          <option value="VIEWER">Viewer</option>
                          <option value="EDITOR">Editor</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => remove(s)}
                          disabled={busyUser === s.userId}
                          aria-label={`Remove ${s.name}`}
                          className="rounded px-2 py-1 text-xs text-stone-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    {rowError?.userId === s.userId && (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {rowError.message}
                      </p>
                    )}
                  </li>
                ))}
                {shares.length === 0 && (
                  <li className="px-3 py-2 text-sm text-stone-500">Not shared with anyone yet.</li>
                )}
              </ul>
            )}
            <p className="text-xs text-stone-500">
              Changes apply on the person&apos;s next action. Removed people lose access immediately.
            </p>
          </section>
        </div>
      </dialog>
    </>
  );
}
