import Link from "next/link";
import { LogoutButton } from "@/components/auth/LogoutButton";

export function AppHeader({ userName }: { userName: string }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/docs" className="font-semibold tracking-tight">
          Docs
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-stone-600">
            Signed in as <span className="font-medium text-stone-900">{userName}</span>
          </span>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
