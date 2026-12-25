import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { createTaskSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { createTask, listTasks } from "@/lib/services/tasks";

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const sp = request.nextUrl.searchParams;
    const taskTypeParam = sp.get("taskType");
    const taskType =
      taskTypeParam === "main" || taskTypeParam === "daily"
        ? taskTypeParam
        : undefined;

    const tasks = await listTasks({
      workspaceId: sp.get("workspaceId") || undefined,
      listId: sp.get("listId") || undefined,
      groupId: sp.get("groupId") || undefined,
      statusId: sp.get("statusId") || undefined,
      taskType,
      includeArchived: sp.get("includeArchived") === "true",
      compact: sp.get("compact") === "true",
    });
    return NextResponse.json({ tasks });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = createTaskSchema.parse(await request.json());
    const task = await createTask(body);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
