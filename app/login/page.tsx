import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/current-user";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-accounts";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/documents");
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="text-sm text-stone-600">Use one of the demo accounts below.</p>
        </div>

        <LoginForm />

        <section aria-labelledby="demo-accounts" className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 id="demo-accounts" className="mb-2 font-medium">
            Demo accounts
          </h2>
          <ul className="space-y-1 text-stone-700">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <span className="font-mono">{a.email}</span> <span className="text-stone-500">({a.note})</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-stone-700">
            Password for all: <span className="font-mono">{DEMO_PASSWORD}</span>
          </p>
        </section>
      </div>
    </main>
  );
}
