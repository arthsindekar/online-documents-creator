"use client";

import Link from "next/link";

type Props = {
  code?: string;
  title: string;
  children: React.ReactNode;
  action?: { label: string; onClick: () => void };
};

/** Full-page message for 404 / 403 / error states. */
export function MessagePage({ code, title, children, action }: Props) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="max-w-md space-y-4 text-center">
        {code && <p className="text-sm font-semibold text-stone-400">{code}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-stone-600">{children}</p>
        <div className="flex justify-center gap-3 pt-2">
          {action && (
            <button onClick={action.onClick} className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100">
              {action.label}
            </button>
          )}
          <Link href="/docs" className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800">
            Back to documents
          </Link>
        </div>
      </div>
    </main>
  );
}
