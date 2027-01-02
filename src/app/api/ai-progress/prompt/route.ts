import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { parseProgressScopeParams } from "@/lib/domain/progress-scopes";
import { generateAiProgressPrompt } from "@/lib/services/ai-progress-update";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const listId = sp.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const scope = parseProgressScopeParams(sp);
    const minutesRaw = sp.get("minutes");
    const minutes = minutesRaw ? Number(minutesRaw) : undefined;
    const data = await generateAiProgressPrompt(listId, {
      ...scope,
      minutes: Number.isFinite(minutes) ? minutes : undefined,
      studyMode: sp.get("studyMode") || undefined,
      topicGroupId: sp.get("topicGroupId") || undefined,
      topicTaskId: sp.get("topicTaskId") || undefined,
      topicLabel: sp.get("topicLabel") || undefined,
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
