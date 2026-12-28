import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { parseProgressScopeParams } from "@/lib/domain/progress-scopes";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";
import {
  generateAiProgressPrompt,
  generateAiStructurePrompt,
} from "@/lib/services/ai-update";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const listId = sp.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const mode = sp.get("mode");
    const scope = parseProgressScopeParams(sp);
    const minutesRaw = sp.get("minutes");
    const minutes = minutesRaw ? Number(minutesRaw) : undefined;
    const extra = {
      ...scope,
      minutes: Number.isFinite(minutes) ? minutes : undefined,
      studyMode: sp.get("studyMode") || undefined,
      topicGroupId: sp.get("topicGroupId") || undefined,
      topicTaskId: sp.get("topicTaskId") || undefined,
      topicLabel: sp.get("topicLabel") || undefined,
    };
    const data =
      mode === "structure"
        ? await generateAiStructurePrompt(listId, extra)
        : await generateAiProgressPrompt(listId, extra);
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
