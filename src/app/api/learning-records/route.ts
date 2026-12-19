import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createLearningRecordSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import {
  createLearningRecordWithTaskSync,
  listLearningRecordsFeed,
} from "@/lib/services/learning";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const records = await listLearningRecordsFeed({
      workspaceId: sp.get("workspaceId") || undefined,
      listId: sp.get("listId") || undefined,
      taskId: sp.get("taskId") || undefined,
      forgettingRisk: sp.get("forgettingRisk") || undefined,
      q: sp.get("q") || undefined,
    });
    return NextResponse.json({ records });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createLearningRecordSchema.parse(await request.json());
    const result = await createLearningRecordWithTaskSync(body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
