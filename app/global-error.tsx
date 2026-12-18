"use client";

import "./globals.css";

// Replaces the root layout when it fails, so it brings its own <html>, <body> and styles,
// and avoids anything (like next/link or the app header) that might depend on what broke.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col items-center justify-center px-4 py-16 font-sans">
        <title>Something went wrong · Docs</title>
        <main className="max-w-md space-y-4 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="text-stone-600">The app hit an unexpected problem. Your saved work is safe.</p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={retry}
              className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
            >
              Try again
            </button>
            {/* A plain link: a full page load is the most reliable way back after a root failure. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/docs" className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100">
              Back to documents
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
