import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { checklistActionSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { mutateChecklist } from "@/lib/services/tasks";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const payload = checklistActionSchema.parse(await request.json());
    const task = await mutateChecklist(id, payload);
    return NextResponse.json({ task });
  } catch (err) {
    return handleRouteError(err);
  }
}
