import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateStatusSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { deleteStatusSafely, updateStatus } from "@/lib/services/hierarchy";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateStatusSchema.parse(await request.json());
    const updated = await updateStatus(id, body);
    return NextResponse.json({ status: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const reassignToStatusId =
      request.nextUrl.searchParams.get("reassignToStatusId") || undefined;
    const result = await deleteStatusSafely(id, reassignToStatusId);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
