import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";
import { readJson } from "@/lib/http";
import { createDocument, listDocuments } from "@/lib/services/documents";
import { createDocumentSchema } from "@/lib/validation";

export async function GET() {
  try {
    const { userId } = await requireSession();
    return NextResponse.json(await listDocuments(userId));
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession();
    // An empty body is allowed: it creates "Untitled document".
    const input = createDocumentSchema.parse(await readJson(req, { allowEmpty: true }));
    const document = await createDocument(userId, input);
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
