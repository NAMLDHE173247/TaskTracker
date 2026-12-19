import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createSessionSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  createLearningSession,
  listLearningSessions,
} from "@/lib/services/learning";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const sessions = await listLearningSessions({
      workspaceId: sp.get("workspaceId") || undefined,
      listId: sp.get("listId") || undefined,
      taskId: sp.get("taskId") || undefined,
      forgettingRisk: sp.get("forgettingRisk") || undefined,
      q: sp.get("q") || undefined,
      includeArchived: sp.get("includeArchived") === "true",
    });
    return NextResponse.json({ sessions });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createSessionSchema.parse(await request.json());
    const session = await createLearningSession(body);
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
