import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateListViewSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { archiveListView, updateListView } from "@/lib/services/views";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateListViewSchema.parse(await request.json());
    const view = await updateListView(id, body);
    return NextResponse.json({ view });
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
    const view = await archiveListView(id);
    return NextResponse.json({ view });
  } catch (err) {
    return handleRouteError(err);
  }
}
