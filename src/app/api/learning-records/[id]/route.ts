import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateLearningRecordSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  setLearningRecordArchived,
  updateLearningRecord,
} from "@/lib/services/learning";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateLearningRecordSchema.parse(await request.json());
    const record = await updateLearningRecord(id, body);
    return NextResponse.json({ record });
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
    const record = await setLearningRecordArchived(id, true);
    return NextResponse.json({ record });
  } catch (err) {
    return handleRouteError(err);
  }
}
