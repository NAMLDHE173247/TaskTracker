import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateGroupSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { setGroupArchived, updateGroup } from "@/lib/services/hierarchy";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateGroupSchema.parse(await request.json());
    const updated = await updateGroup(id, body);
    return NextResponse.json({ group: updated });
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
    const archived = await setGroupArchived(id, true);
    return NextResponse.json({ group: archived });
  } catch (err) {
    return handleRouteError(err);
  }
}
