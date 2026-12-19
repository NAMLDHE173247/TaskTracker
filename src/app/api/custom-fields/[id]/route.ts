import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateCustomFieldSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  setCustomFieldArchived,
  updateCustomField,
} from "@/lib/services/views";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateCustomFieldSchema.parse(await request.json());
    const customField = await updateCustomField(id, body);
    return NextResponse.json({ customField });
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
    const customField = await setCustomFieldArchived(id, true);
    return NextResponse.json({ customField });
  } catch (err) {
    return handleRouteError(err);
  }
}
