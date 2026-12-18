import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";
import { readJson } from "@/lib/http";
import { removeShare, updateShareRole } from "@/lib/services/shares";
import { documentIdSchema, updateShareSchema, userIdSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/documents/[id]/shares/[userId]">;

async function parseParams(ctx: Ctx) {
  const params = await ctx.params;
  return { id: documentIdSchema.parse(params.id), targetUserId: userIdSchema.parse(params.userId) };
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const { id, targetUserId } = await parseParams(ctx);
    const { role } = updateShareSchema.parse(await readJson(req));
    return NextResponse.json({ share: await updateShareRole(userId, id, targetUserId, role) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { userId } = await requireSession();
    const { id, targetUserId } = await parseParams(ctx);
    await removeShare(userId, id, targetUserId);
    return new Response(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
