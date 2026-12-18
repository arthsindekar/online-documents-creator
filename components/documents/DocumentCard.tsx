import Link from "next/link";
import { DeleteDocumentButton } from "@/components/documents/DeleteDocumentButton";
import { canEdit, canManage, type Role } from "@/lib/access";
import { formatRelative } from "@/lib/format";

type Props = { id: string; title: string; updatedAt: Date; role: Role; ownerName: string };

export function DocumentCard({ id, title, updatedAt, role, ownerName }: Props) {
  return (
    <li className="group relative flex items-start justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-300 hover:shadow-sm">
      <div className="min-w-0 space-y-2">
        <Link href={`/docs/${id}`} className="block truncate font-medium after:absolute after:inset-0">
          {title}
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          {role === "OWNER" ? (
            <Badge tone="green">Owner</Badge>
          ) : (
            <>
              <span>Shared by {ownerName}</span>
              <Badge tone={canEdit(role) ? "blue" : "stone"}>{canEdit(role) ? "Can edit" : "View only"}</Badge>
            </>
          )}
          <time dateTime={updatedAt.toISOString()} title={updatedAt.toLocaleString("en-US")}>
            Updated {formatRelative(updatedAt)}
          </time>
        </div>
      </div>
      {/* Sits above the card-wide link overlay so it stays clickable. */}
      {canManage(role) && (
        <div className="relative z-10">
          <DeleteDocumentButton id={id} title={title} />
        </div>
      )}
    </li>
  );
}

function Badge({ tone, children }: { tone: "green" | "blue" | "stone"; children: React.ReactNode }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    blue: "bg-sky-50 text-sky-700 ring-sky-200",
    stone: "bg-stone-100 text-stone-700 ring-stone-200",
  };
  return <span className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}
