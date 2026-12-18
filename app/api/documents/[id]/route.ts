import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";
import { readJson } from "@/lib/http";
import { deleteDocument, getDocument, updateDocument } from "@/lib/services/documents";
import { documentIdSchema, updateDocumentSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/documents/[id]">;

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const id = documentIdSchema.parse((await ctx.params).id);
    return NextResponse.json({ document: await getDocument(userId, id) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const id = documentIdSchema.parse((await ctx.params).id);
    const input = updateDocumentSchema.parse(await readJson(req));
    return NextResponse.json(await updateDocument(userId, id, input));
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const id = documentIdSchema.parse((await ctx.params).id);
    await deleteDocument(userId, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
