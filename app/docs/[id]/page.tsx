import { forbidden, notFound } from "next/navigation";
import { DocumentEditor } from "@/components/editor/DocumentEditor";
import { requireUser } from "@/lib/current-user";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getDocument, type DocumentDetail } from "@/lib/services/documents";

export default async function DocumentPage({ params }: PageProps<"/docs/[id]">) {
  const { id } = await params;
  const user = await requireUser();

  let doc: DocumentDetail;
  try {
    doc = await getDocument(user.id, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    if (err instanceof ForbiddenError) forbidden(); // renders forbidden.tsx with HTTP 403
    throw err; // anything else goes to error.tsx
  }

  const { id: docId, title, content, version, role, ownerName } = doc;
  return <DocumentEditor key={docId} doc={{ id: docId, title, content, version, role, ownerName }} />;
}
