import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  Group,
  List,
  ListView,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import {
  buildChecklistScopeOptions,
  parseProgressScopeParams,
  serializeProgressScopeFilter,
} from "@/lib/domain/progress-scopes";
import {
  createListWithDefaultView,
  createWorkspaceWithDefaults,
} from "@/lib/services/hierarchy";
import { createTask } from "@/lib/services/tasks";
import { getAiListContext } from "@/lib/services/ai-context";

describe("AI scopes & full context endpoint", () => {
  let wsId = "";
  let listId = "";
  let dailyTaskId = "";
  let archivedTaskId = "";

  beforeAll(async () => {
    await connectDB();
    const ws = await createWorkspaceWithDefaults({
      name: `__Test_AI_Ctx_${Date.now()}`,
    });
    wsId = String(ws._id);
    const list = await createListWithDefaultView({
      workspaceId: wsId,
      name: "AI Context List",
    });
    listId = String(list._id);

    await createTask({
      workspaceId: wsId,
      listId,
      taskType: "main",
      title: "Tuần 1 - Biến",
      checklistItems: [
        { title: "[Lý thuyết] Kiểu int" },
        { title: "[Bài tập] Clamp HP", isCompleted: true },
      ],
    });
    const daily = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "Luyện LeetCode 30p",
      checklistItems: [{ title: "Giải 1 bài Easy" }],
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2027-01-01",
      },
    });
    dailyTaskId = String(daily._id);

    const arch = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "main",
      title: "Bài đã lưu trữ",
    });
    archivedTaskId = String(arch._id);
    await Task.findByIdAndUpdate(archivedTaskId, {
      $set: { isArchived: true, archivedAt: new Date() },
    });
  });

  afterAll(async () => {
    if (wsId) {
      await Promise.all([
        Task.deleteMany({ workspaceId: wsId }),
        Group.deleteMany({ workspaceId: wsId }),
        ListView.deleteMany({ listId }),
        Status.deleteMany({ workspaceId: wsId }),
        List.deleteMany({ workspaceId: wsId }),
        Workspace.deleteMany({ _id: wsId }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("defaults includeCompletedChecklist to true and round-trips multi-select params", () => {
    const empty = parseProgressScopeParams(new URLSearchParams());
    expect(empty.includeCompletedChecklist).toBe(true);

    const qs = serializeProgressScopeFilter({
      groupIds: ["g1", "g2"],
      taskIds: ["t1"],
      checklistItemIds: ["c1", "c2"],
      sessionIds: ["s1"],
      targetSessionId: "sTarget",
      includeCompletedChecklist: false,
    });
    const parsed = parseProgressScopeParams(qs);
    expect(parsed.groupIds).toEqual(["g1", "g2"]);
    expect(parsed.taskIds).toEqual(["t1"]);
    expect(parsed.checklistItemIds).toEqual(["c1", "c2"]);
    expect(parsed.sessionIds).toEqual(["s1"]);
    expect(parsed.targetSessionId).toBe("sTarget");
    expect(parsed.includeCompletedChecklist).toBe(false);
  });

  it("returns FULL checklistItems, BOTH main and daily tasks, masteryLevels, and separates archived tasks", async () => {
    const ctx = await getAiListContext(listId);
    expect(ctx.masteryLevels.length).toBeGreaterThanOrEqual(0);
    expect(ctx.tasks.some((t) => t.taskType === "main")).toBe(true);
    expect(ctx.tasks.some((t) => t._id === dailyTaskId && t.taskType === "daily")).toBe(true);
    expect(ctx.tasks.some((t) => t._id === archivedTaskId)).toBe(false);
    expect(ctx.archivedTasks.some((t) => t._id === archivedTaskId)).toBe(true);

    const mainTask = ctx.tasks.find((t) => t.taskType === "main")!;
    expect(mainTask.checklistItems).toHaveLength(2);

    const allChecks = buildChecklistScopeOptions(ctx.tasks);
    expect(allChecks).toHaveLength(3);
    const incomplete = buildChecklistScopeOptions(ctx.tasks, { onlyIncomplete: true });
    expect(incomplete).toHaveLength(2);
    expect(allChecks[0].tag).toBe("Lý thuyết");
  });
});
