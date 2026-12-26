import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getTaskDetailBundle } from "@/lib/services/learning";
import { updateTaskSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  getTaskById,
  setTaskArchived,
  updateTask,
} from "@/lib/services/tasks";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    if (request.nextUrl.searchParams.get("include") === "detail") {
      return NextResponse.json(await getTaskDetailBundle(id));
    }
    const task = await getTaskById(id);
    return NextResponse.json({ task });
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
    const body = updateTaskSchema.parse(await request.json());
    const task = await updateTask(id, body);
    return NextResponse.json({ task });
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
    const task = await setTaskArchived(id, true);
    return NextResponse.json({ task });
  } catch (err) {
    return handleRouteError(err);
  }
}
