import { AppHeader } from "@/components/AppHeader";
import { DocumentCard } from "@/components/documents/DocumentCard";
import { ImportButton } from "@/components/documents/ImportButton";
import { NewDocumentButton } from "@/components/documents/NewDocumentButton";
import { requireUser } from "@/lib/current-user";
import { listDocuments } from "@/lib/services/documents";

export default async function DashboardPage() {
  const user = await requireUser();
  const { owned, shared } = await listDocuments(user.id);

  return (
    <>
      <AppHeader userName={user.name} />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-10 px-4 py-8">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
          <div className="flex items-start gap-3">
            <ImportButton />
            <NewDocumentButton />
          </div>
        </div>

        <Section title="My documents" count={owned.length} empty="You haven't created any documents yet. Click “New document” to start one, or import a file.">
          {owned.map((d) => (
            <DocumentCard key={d.id} {...d} />
          ))}
        </Section>

        <Section title="Shared with me" count={shared.length} empty="Nothing has been shared with you yet. Documents others share with you will appear here.">
          {shared.map(({ ownerName, role, ...d }) => (
            <DocumentCard key={d.id} {...d} sharedBy={{ ownerName, role }} />
          ))}
        </Section>
      </main>
    </>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
        {title} <span className="font-normal">({count})</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-500">{empty}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">{children}</ul>
      )}
    </section>
  );
}
