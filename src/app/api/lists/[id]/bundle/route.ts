import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import {
  getListById,
  listGroups,
  listStatuses,
} from "@/lib/services/hierarchy";
import { listTasks } from "@/lib/services/tasks";
import { listCustomFields, listListViews } from "@/lib/services/views";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const includeArchived =
      request.nextUrl.searchParams.get("includeArchived") === "true";

    const listPromise = getListById(id);
    const [list, groups, statuses, tasks, customFields, views] = await Promise.all([
      listPromise,
      listGroups(id),
      listPromise.then((item) => listStatuses(String(item.workspaceId))),
      listTasks({
        listId: id,
        taskType: "main",
        includeArchived,
        preview: true,
      }),
      listCustomFields(id),
      listListViews(id),
    ]);

    return NextResponse.json({
      list,
      groups,
      statuses,
      tasks,
      customFields,
      views,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
