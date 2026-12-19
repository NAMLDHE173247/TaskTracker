import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateWorkspaceSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  deleteWorkspacePermanently,
  setWorkspaceArchived,
  updateWorkspace,
} from "@/lib/services/hierarchy";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateWorkspaceSchema.parse(await request.json());
    const updated = await updateWorkspace(id, body);
    return NextResponse.json({ workspace: updated });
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
    const permanent =
      request.nextUrl.searchParams.get("permanent") === "true";
    if (permanent) {
      const result = await deleteWorkspacePermanently(id);
      return NextResponse.json(result);
    }
    const archived = await setWorkspaceArchived(id, true);
    return NextResponse.json({ workspace: archived });
  } catch (err) {
    return handleRouteError(err);
  }
}
