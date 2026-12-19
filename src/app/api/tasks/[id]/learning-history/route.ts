import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import { getTaskLearningHistory } from "@/lib/services/learning";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const history = await getTaskLearningHistory(id);
    return NextResponse.json(history);
  } catch (err) {
    return handleRouteError(err);
  }
}
