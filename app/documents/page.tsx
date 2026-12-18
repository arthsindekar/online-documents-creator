import { LogoutButton } from "@/components/auth/LogoutButton";
import { requireUser } from "@/lib/current-user";

// Skeleton for the auth milestone; the document lists come in the next task.
export default async function DocumentsPage() {
  const user = await requireUser();
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Documents</h1>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-stone-600">{user.name}</span>
          <LogoutButton />
        </div>
      </header>
    </main>
  );
}
