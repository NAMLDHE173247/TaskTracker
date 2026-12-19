import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateListSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  deleteListPermanently,
  getListById,
  setListArchived,
  updateList,
} from "@/lib/services/hierarchy";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const list = await getListById(id);
    return NextResponse.json({ list });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateListSchema.parse(await request.json());
    const updated = await updateList(id, body);
    return NextResponse.json({ list: updated });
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
      const result = await deleteListPermanently(id);
      return NextResponse.json(result);
    }
    const archived = await setListArchived(id, true);
    return NextResponse.json({ list: archived });
  } catch (err) {
    return handleRouteError(err);
  }
}
