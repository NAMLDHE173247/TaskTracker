import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  Group,
  LearningRecord,
  LearningSession,
  List,
  ListView,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import {
  createWorkspaceWithDefaults,
  createListWithDefaultView,
} from "@/lib/services/hierarchy";
import { createTask } from "@/lib/services/tasks";
import {
  applyAiProgressUpdate,
  applyAiStructureUpdate,
  extractJsonFromAiResponse,
  generateAiProgressPrompt,
  generateAiStructurePrompt,
  previewAiProgressUpdate,
  previewAiStructureUpdate,
} from "@/lib/services/ai-update";

describe("AI Progress Update via Prompt & JSON", () => {
  let wsId = "";
  let listId = "";
  let taskId = "";
  let createdSessionId = "";

  beforeAll(async () => {
    await connectDB();
    const ws = await createWorkspaceWithDefaults({
      name: `__Test_AI_Update_${Date.now()}`,
    });
    wsId = String(ws._id);
    const list = await createListWithDefaultView({
      workspaceId: wsId,
      name: "C# Core Test",
    });
    listId = String(list._id);
    const task = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "main",
      title: "Method & Ref/Out",
      checklistItems: [
        { title: "Return" },
        { title: "Ref" },
        { title: "Out" },
      ],
    });
    taskId = String(task._id);
  });

  afterAll(async () => {
    if (wsId) {
      await Promise.all([
        LearningRecord.deleteMany({ taskId }),
        createdSessionId
          ? LearningSession.deleteMany({ _id: createdSessionId })
          : Promise.resolve(),
        Task.deleteMany({ workspaceId: wsId }),
        Group.deleteMany({ workspaceId: wsId }),
        ListView.deleteMany({ listId }),
        Status.deleteMany({ workspaceId: wsId }),
        List.deleteMany({ workspaceId: wsId }),
        Workspace.deleteMany({ _id: wsId }),
      ]);
    }
    await mongoose.disconnect();
  });

  it("extracts JSON from fenced markdown blocks and builds contextual prompt", async () => {
    const parsed = extractJsonFromAiResponse(
      'Here is your result:\n```json\n{"updates": [{"taskTitle": "A"}]}\n```'
    );
    expect(parsed).toEqual({ updates: [{ taskTitle: "A" }] });

    const { prompt } = await generateAiProgressPrompt(listId);
    expect(prompt).toContain("Method & Ref/Out");
    expect(prompt).toContain("Đang học");
    expect(prompt).toContain("checklistUpdates");
    expect(prompt).toContain("nextReviewDate");
  });

  it("previews and applies status, mastery, checklist, nextReviewDate, and learning record atomically", async () => {
    const aiResponse = `\`\`\`json
    {
      "session": {
        "title": "Buổi ôn Method với ChatGPT",
        "sessionDate": "2026-12-19",
        "summary": "Thực hành ref và out"
      },
      "updates": [
        {
          "taskId": "${taskId}",
          "taskTitle": "Method & Ref/Out",
          "masteryAfter": 2,
          "statusName": "Đang học",
          "nextReviewDate": "2026-12-23",
          "checklistUpdates": [
            { "title": "Return", "isCompleted": true },
            { "title": "Ref", "isCompleted": true }
          ],
          "newChecklistItems": ["Params"],
          "activities": "Viết bài TakeDamageRef",
          "results": "Tự viết được với 1 gợi ý nhỏ",
          "mistakes": "Quên gán biến out trước khi return",
          "reviewPoints": "Ôn lại out vs ref",
          "assessment": "Lên mức 2",
          "assistanceLevel": "hint"
        }
      ]
    }
    \`\`\``;

    const preview = await previewAiProgressUpdate(listId, aiResponse);
    expect(preview.items[0].matched).toBe(true);
    expect(preview.items[0].nextStatus).toBe("Đang học");
    expect(preview.items[0].masteryAfter).toBe(2);

    const applied = await applyAiProgressUpdate(listId, preview.payload);
    createdSessionId = applied.sessionId;
    expect(applied.updatedCount).toBe(1);

    const updatedTask = await Task.findById(taskId).lean();
    expect(updatedTask?.masteryLevel).toBe(2);
    expect(updatedTask?.nextReviewDate).toBe("2026-12-23");
    expect(updatedTask?.checklistItems.length).toBe(4);
    expect(
      updatedTask?.checklistItems.filter((c) => c.isCompleted).length
    ).toBe(2);

    const recs = await LearningRecord.find({ taskId }).lean();
    expect(recs.length).toBe(1);
    expect(recs[0].results).toBe("Tự viết được với 1 gợi ý nhỏ");
  });

  it("generates structure prompt, previews, and applies groups & tasks structure updates", async () => {
    const { prompt } = await generateAiStructurePrompt(listId);
    expect(prompt).toContain("cấu trúc bảng học");
    expect(prompt).toContain("Method & Ref/Out");
    expect(prompt).toContain("groupName");

    const aiStructureResponse = `\`\`\`json
    {
      "summary": "Tạo giai đoạn C# Core và OOP, di chuyển bài cũ",
      "groups": [
        { "action": "create", "name": "C# Core", "position": 0 }
      ],
      "tasks": [
        {
          "action": "update",
          "taskId": "${taskId}",
          "title": "Method & Ref/Out",
          "newTitle": "Hàm & Phương thức (Method)",
          "groupName": "C# Core",
          "addChecklistItems": ["Out vs Ref"]
        },
        {
          "action": "create",
          "title": "Class & Object",
          "groupName": "OOP",
          "checklistItems": ["Khởi tạo instance", "Constructor"]
        }
      ]
    }
    \`\`\``;

    const preview = await previewAiStructureUpdate(listId, aiStructureResponse);
    expect(preview.mode).toBe("structure");
    expect(preview.groupChanges.length).toBe(1);
    expect(preview.taskChanges.length).toBe(2);
    expect(preview.taskChanges[1].willCreateGroup).toBe(true);

    const applied = await applyAiStructureUpdate(listId, preview.payload);
    expect(applied.mode).toBe("structure");
    expect(applied.createdGroups).toBe(2);
    expect(applied.updatedTasks).toBe(1);
    expect(applied.createdTasks).toBe(1);

    const updatedTask = await Task.findById(taskId).lean();
    expect(updatedTask?.title).toBe("Hàm & Phương thức (Method)");
    expect(updatedTask?.checklistItems.length).toBe(5);
  });
});
