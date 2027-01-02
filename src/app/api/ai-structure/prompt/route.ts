import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { parseProgressScopeParams } from "@/lib/domain/progress-scopes";
import { generateAiStructurePrompt } from "@/lib/services/ai-structure-update";
import { BadRequestError, handleRouteError } from "@/lib/services/errors";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const listId = sp.get("listId");
    if (!listId) throw new BadRequestError("listId query param is required");
    const scope = parseProgressScopeParams(sp);
    const data = await generateAiStructurePrompt(listId, {
      taskId: scope.taskId,
      taskIds: scope.taskIds,
      groupIds: scope.groupIds,
      checklistItemIds: scope.checklistItemIds,
      includeCompletedChecklist: scope.includeCompletedChecklist,
      includeGroups: scope.includeGroups,
      includeChecklists: scope.includeChecklists,
      scopeLabel: scope.scopeLabel,
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
