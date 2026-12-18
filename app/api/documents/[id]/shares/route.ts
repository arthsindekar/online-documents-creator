import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";
import { readJson } from "@/lib/http";
import { addShare, listShares } from "@/lib/services/shares";
import { addShareSchema, documentIdSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/documents/[id]/shares">;

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const id = documentIdSchema.parse((await ctx.params).id);
    return NextResponse.json({ shares: await listShares(userId, id) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const id = documentIdSchema.parse((await ctx.params).id);
    const input = addShareSchema.parse(await readJson(req));
    return NextResponse.json({ share: await addShare(userId, id, input) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
