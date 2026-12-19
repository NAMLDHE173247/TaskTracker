import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { updateSessionSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  getLearningSessionById,
  setLearningSessionArchived,
  updateLearningSession,
} from "@/lib/services/learning";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const session = await getLearningSessionById(id);
    return NextResponse.json({ session });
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
    const body = updateSessionSchema.parse(await request.json());
    const session = await updateLearningSession(id, body);
    return NextResponse.json({ session });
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
    const session = await setLearningSessionArchived(id, true);
    return NextResponse.json({ session });
  } catch (err) {
    return handleRouteError(err);
  }
}
