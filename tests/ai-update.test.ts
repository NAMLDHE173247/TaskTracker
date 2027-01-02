import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  CustomField,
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
  createListWithDefaultView,
  createWorkspaceWithDefaults,
} from "@/lib/services/hierarchy";
import { createTask } from "@/lib/services/tasks";
import {
  applyAiProgressUpdate,
  generateAiProgressPrompt,
  previewAiProgressUpdate,
} from "@/lib/services/ai-progress-update";
import {
  applyAiStructureUpdate,
  generateAiStructurePrompt,
  previewAiStructureUpdate,
} from "@/lib/services/ai-structure-update";

describe("Strict separated AI Structure & Progress flows (R1–R5)", () => {
  let wsId = "";
  let listId = "";
  let taskId = "";
  let dailyTaskId = "";
  let dupTask1Id = "";
  let dupTask2Id = "";
  let createdSessionIds: string[] = [];

  beforeAll(async () => {
    await connectDB();
    const ws = await createWorkspaceWithDefaults({
      name: `__Test_AI_V4_${Date.now()}`,
    });
    wsId = String(ws._id);
    const list = await createListWithDefaultView({
      workspaceId: wsId,
      name: "C# Core v4",
    });
    listId = String(list._id);

    await CustomField.create({
      listId,
      key: "repo_link",
      name: "Link repo",
      type: "url",
      options: [],
      position: 0,
      isRequired: false,
      isArchived: false,
    });

    const task = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "main",
      title: "Method & Ref/Out",
      description: "Mô tả khung Method",
      knowledge: "Pass by value vs ref/out",
      practice: "TakeDamageRef",
      notes: "Ghi chú ban đầu",
      dueDate: "2027-01-10",
      startTime: "19:00",
      endTime: "20:00",
      checklistItems: [
        { title: "Return" },
        { title: "Ref" },
        { title: "Out", isCompleted: true },
      ],
      customValues: { repo_link: "https://github.com/example/start" },
    });
    taskId = String(task._id);

    const daily = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "Đọc Docs mỗi ngày",
      checklistItems: [{ title: "Đọc 10 phút" }],
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2027-01-01",
      },
    });
    dailyTaskId = String(daily._id);

    // Duplicate-named main + daily pair to test strict R5.5 matching
    const d1 = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "main",
      title: "Trùng tên",
    });
    dupTask1Id = String(d1._id);
    const d2 = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "trùng  tên",
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2027-01-01",
      },
    });
    dupTask2Id = String(d2._id);

    // Seed 1 OLD session for `task` (plus 22 newer unrelated sessions) to test R5.7 per-task history!
    const oldSess = await LearningSession.create({
      workspaceId: wsId,
      title: "Buổi cũ nhất của Method",
      sessionDate: "2026-01-05",
      homework: "Ôn lại out vs ref",
      nextSessionPlan: "Code bài TakeDamage",
      isArchived: false,
    });
    createdSessionIds.push(String(oldSess._id));
    await LearningRecord.create({
      sessionId: oldSess._id,
      taskId: task._id,
      mistakes: "Quên gán biến out",
      masteryBefore: 0,
      masteryAfter: 1,
      assistanceLevel: "hint",
      exercises: [{ title: "Bài cũ", score: 65, result: "Cần sửa" }],
      questions: [{ question: "out khác ref?", result: "Chưa vững" }],
      isArchived: false,
    });

    for (let i = 0; i < 22; i++) {
      const s = await LearningSession.create({
        workspaceId: wsId,
        title: `Buổi khác ${i}`,
        sessionDate: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`,
        isArchived: false,
      });
      createdSessionIds.push(String(s._id));
    }
  });

  afterAll(async () => {
    if (wsId) {
      const validTaskIds = [taskId, dailyTaskId, dupTask1Id, dupTask2Id].filter(Boolean);
      await Promise.all([
        validTaskIds.length > 0
          ? LearningRecord.deleteMany({ taskId: { $in: validTaskIds } })
          : Promise.resolve(),
        createdSessionIds.length > 0
          ? LearningSession.deleteMany({ _id: { $in: createdSessionIds } })
          : Promise.resolve(),
        CustomField.deleteMany({ listId }),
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

  it("R2/R3/R5.7/R5.10: includes all fields, daily tasks, non-standard wrong questions, per-task old history, manifest, and no /end", async () => {
    const res = await generateAiProgressPrompt(listId, {
      sessionIds: [createdSessionIds[1]], // unrelated ref session; targetSessionId NOT set!
    });

    expect(res.prompt).not.toContain("/end");
    expect(res.prompt).not.toContain("KẾT THÚC BUỔI");
    expect(res.prompt).toContain("Method & Ref/Out");
    expect(res.prompt).toContain("Đọc Docs mỗi ngày");
    expect(res.prompt).toContain("https://github.com/example/start");
    expect(res.prompt).toContain("Ghi chú ban đầu");
    expect(res.prompt).toContain("2027-01-10");
    // Per-task history preserved even though 22 newer unrelated sessions exist!
    expect(res.prompt).toContain("Buổi cũ nhất của Method");
    expect(res.prompt).toContain("Quên gán biến out");
    expect(res.prompt).toContain("out khác ref?");
    expect(res.prompt).toContain("Chưa vững");
    expect(res.manifest.totalChars).toBe(res.prompt.length);
    expect(res.manifest.fieldStats.filled).toContain("customValues");
    expect(res.manifest.fieldStats.filled).toContain("learningHistory");
    // R5.10: sessionIds did NOT inject session.sessionId into template
    const tplObj = JSON.parse(res.jsonTemplate);
    expect(tplObj.kind).toBe("progress");
    expect(tplObj.session.sessionId).toBeUndefined();
    expect(res.progressUpdatePrompt).toContain('"kind": "progress"');
  });

  it("R3/R4/R5.1/R5.2/R5.4/R5.8/R5.9: full Progress round-trip, add-then-update checklist, non-destructive null/'', duplicate block, and upsert", async () => {
    const firstJson = JSON.stringify({
      kind: "progress",
      session: {
        title: "Buổi Method thực chiến",
        sessionDate: "2027-01-02",
        startedAt: "2027-01-02T19:00:00+07:00",
        endedAt: "2027-01-02T20:15:00+07:00",
        durationMinutes: 75,
        summary: "Thực hành ref/out",
        strengths: "Tư duy tốt",
        weaknesses: "Hay quên case biên",
        effortScore: 9,
        resultScore: 8,
        forgettingRisk: "low",
        forgettingReason: "Đã code lại 2 lần",
        homework: "Viết TryDivide",
        nextSessionPlan: "Học OOP",
        commitMessage: "feat: practice ref/out",
        auditNotes: "Chấm chặt",
      },
      updates: [
        {
          taskId,
          taskTitle: "Method & Ref/Out",
          masteryAfter: 2,
          statusName: "Đang học",
          nextReviewDate: "2027-01-05",
          notes: "Cập nhật ghi chú",
          customValues: { repo_link: "https://github.com/example/updated" },
          addChecklistItems: ["[Bài tập] Viết TryParse"],
          checklistUpdates: [
            { title: "Return", isCompleted: true },
            { title: "[Bài tập] Viết TryParse", isCompleted: true },
          ],
          activities: "Code TakeDamageRef",
          results: "Đạt 85đ",
          mistakes: "Thiếu clamp",
          reviewPoints: "Ôn out",
          assessment: "Lên mức 2",
          assistanceLevel: "hint",
          masteryEvidence: "Sửa xong sau 1 gợi ý",
          exercises: [
            {
              title: "TakeDamageRef",
              code: "void TakeDamageRef(ref int hp){}",
              codeUrl: "https://github.com/example/ex1",
              result: "Pass",
              score: 85,
              executionVerified: true,
            },
          ],
          questions: [
            {
              question: "Ref bắt buộc khởi tạo?",
              userAnswer: "Có",
              expectedAnswer: "Có",
              result: "Đúng",
              feedback: "Tốt",
            },
          ],
        },
      ],
    });

    const preview1 = await previewAiProgressUpdate(listId, firstJson);
    expect(preview1.items[0].matched).toBe(true);
    expect(preview1.duplicateWarning).toBeNull();
    // Add-then-update verified!
    expect(preview1.items[0].checklistAdded).toEqual(["[Bài tập] Viết TryParse"]);
    expect(
      preview1.items[0].checklistUpdated?.some(
        (c) => c.title === "[Bài tập] Viết TryParse" && c.isCompleted === true
      )
    ).toBe(true);

    const applied1 = await applyAiProgressUpdate(listId, preview1.payload);
    createdSessionIds.push(applied1.sessionId);

    const sess1 = await LearningSession.findById(applied1.sessionId).lean();
    expect(sess1?.effortScore).toBe(9);
    expect(sess1?.resultScore).toBe(8);
    expect(sess1?.startedAt?.toISOString()).toBe(
      new Date("2027-01-02T19:00:00+07:00").toISOString()
    );
    expect(sess1?.commitMessage).toBe("feat: practice ref/out");

    const rec1 = await LearningRecord.findOne({
      sessionId: applied1.sessionId,
      taskId,
    }).lean();
    expect(rec1?.masteryBefore).toBe(0);
    expect(rec1?.exercises[0].codeUrl).toBe("https://github.com/example/ex1");
    expect(rec1?.questions[0].result).toBe("Đúng");

    // Duplicate paste without sessionId MUST warn and block Apply
    const dupPreview = await previewAiProgressUpdate(listId, firstJson);
    expect(dupPreview.duplicateWarning?.existingSessionId).toBe(applied1.sessionId);
    await expect(
      applyAiProgressUpdate(listId, dupPreview.payload)
    ).rejects.toThrow();

    // Update existing session with effortScore: null, "", unknown assistanceLevel, customValues: { repo_link: null }, duplicate checklist add
    const patchJson = JSON.stringify({
      kind: "progress",
      session: {
        sessionId: applied1.sessionId,
        title: "Buổi Method thực chiến",
        sessionDate: "2027-01-02",
        effortScore: null,
        resultScore: "",
        startedAt: null,
      },
      updates: [
        {
          taskId,
          taskTitle: "Method & Ref/Out",
          masteryAfter: 2,
          assistanceLevel: "unknown",
          notes: "",
          nextReviewDate: null,
          customValues: { repo_link: null },
          addChecklistItems: ["  return  "], // duplicate!
          checklistUpdates: [{ title: "Return", isCompleted: null }],
          exercises: [],
        },
      ],
    });

    const patchPreview = await previewAiProgressUpdate(listId, patchJson);
    expect(patchPreview.items[0].checklistSkippedDuplicates).toEqual(["return"]);
    await applyAiProgressUpdate(listId, patchPreview.payload);

    // Verify NOTHING was wiped, masteryBefore kept, record count unchanged!
    const sessAfter = await LearningSession.findById(applied1.sessionId).lean();
    expect(sessAfter?.effortScore).toBe(9);
    expect(sessAfter?.resultScore).toBe(8);
    expect(sessAfter?.startedAt).not.toBeNull();

    const taskAfter = await Task.findById(taskId).lean();
    expect(taskAfter?.notes).toBe("Cập nhật ghi chú");
    expect(taskAfter?.nextReviewDate).toBe("2027-01-05");
    expect(taskAfter?.customValues?.repo_link).toBe("https://github.com/example/updated");
    expect(taskAfter?.checklistItems).toHaveLength(4);
    expect(taskAfter?.checklistItems.find((c) => c.title === "Return")?.isCompleted).toBe(true);

    const recsAfter = await LearningRecord.find({
      sessionId: applied1.sessionId,
      taskId,
    }).lean();
    expect(recsAfter).toHaveLength(1);
    expect(recsAfter[0].masteryBefore).toBe(0);
    expect(recsAfter[0].assistanceLevel).toBe("hint");
    expect(recsAfter[0].exercises).toHaveLength(1);
  });

  it("R5.5: rejects ambiguous duplicate-titled task without taskId", async () => {
    const raw = JSON.stringify({
      kind: "progress",
      updates: [{ taskTitle: "Trùng tên", notes: "Hi" }],
    });
    const prev = await previewAiProgressUpdate(listId, raw);
    expect(prev.items[0].matched).toBe(false);
    expect(prev.items[0].ambiguous).toBe(true);
    await expect(applyAiProgressUpdate(listId, prev.payload)).rejects.toThrow(/taskId/i);
  });

  it("R1/R4/R5.4: Structure creates customField + uses it in same payload, never silently deletes checklists, supports add-then-rename & restore", async () => {
    const structPrompt = await generateAiStructurePrompt(listId);
    expect(structPrompt.prompt).toContain("Method & Ref/Out");
    expect(structPrompt.jsonTemplate).toContain('"kind": "structure"');
    // Rule requiring taskId + title on every edited task
    expect(structPrompt.prompt).toContain("taskId");
    expect(structPrompt.prompt).toContain("kể cả khi title không đổi");
    // Current customValues printed in Structure prompt
    expect(structPrompt.prompt).toContain("https://github.com/example/updated");

    // Archive 1 group and 1 task to verify archived sections appear in Structure prompt
    const archGroup = await Group.create({
      workspaceId: wsId,
      listId,
      name: "Nhóm đã lưu trữ test",
      color: "#64748b",
      position: 99,
      isArchived: true,
      archivedAt: new Date(),
    });
    const archTask = await Task.create({
      workspaceId: wsId,
      listId,
      groupId: archGroup._id,
      taskType: "main",
      title: "Bài đã lưu trữ test",
      position: 99,
      isArchived: true,
      archivedAt: new Date(),
    });
    const promptWithArchived = await generateAiStructurePrompt(listId);
    expect(promptWithArchived.prompt).toContain("Nhóm đã lưu trữ test");
    expect(promptWithArchived.prompt).toContain("Bài đã lưu trữ test");
    await Task.findByIdAndDelete(archTask._id);
    await Group.findByIdAndDelete(archGroup._id);

    // Block Progress-only customValues keys at schema/preview AND apply levels
    for (const blockedKey of [
      "buoi_hoc_da_lam_gi",
      "loi_hay_mac_diem_can_on",
      "danh_gia_chi_tiet_bai_da_lam",
    ]) {
      await expect(
        previewAiStructureUpdate(
          listId,
          JSON.stringify({
            kind: "structure",
            tasks: [
              {
                action: "update",
                taskId,
                title: "Method & Ref/Out",
                customValues: { [blockedKey]: "forbidden value" },
              },
            ],
          })
        )
      ).rejects.toThrow(blockedKey);
      await expect(
        applyAiStructureUpdate(listId, {
          kind: "structure",
          tasks: [
            {
              action: "update",
              taskId,
              title: "Method & Ref/Out",
              customValues: { [blockedKey]: "forbidden value" },
            },
          ],
        })
      ).rejects.toThrow(blockedKey);
    }

    const raw = JSON.stringify({
      kind: "structure",
      summary: "Thêm customField mới, thêm + đổi tên checklist, archive & restore",
      groups: [{ action: "create", name: "C# Core", position: 0 }],
      customFields: [
        { action: "create", key: "difficulty", name: "Độ khó", type: "select", options: [{ id: "easy", label: "Dễ" }] },
      ],
      tasks: [
        {
          action: "update",
          taskId,
          title: "Method & Ref/Out",
          groupName: "C# Core",
          customValues: { difficulty: "easy" },
          addChecklistItems: ["Params"],
          checklistItems: [{ title: "Return" }], // MUST NOT silently delete Ref, Out, TryParse!
          checklistUpdates: [{ title: "Params", newTitle: "Từ khóa Params" }],
        },
        {
          action: "archive",
          taskId: dailyTaskId,
          title: "Đọc Docs mỗi ngày",
        },
      ],
    });

    const prev = await previewAiStructureUpdate(listId, raw);
    expect(prev.customFieldChanges[0].action).toBe("create");
    expect(prev.taskChanges[0].error).toBeUndefined();

    const applied = await applyAiStructureUpdate(listId, prev.payload);
    expect(applied.createdCustomFields).toBe(1);
    expect(applied.archivedTasks).toBe(1);

    const updated = await Task.findById(taskId).lean();
    expect(updated?.customValues?.difficulty).toBe("easy");
    const titles = (updated?.checklistItems ?? []).map((c) => c.title);
    expect(titles).toContain("Return");
    expect(titles).toContain("Ref");
    expect(titles).toContain("Out");
    expect(titles).toContain("Từ khóa Params");

    // Restore daily task
    await applyAiStructureUpdate(listId, {
      kind: "structure",
      tasks: [{ action: "restore", taskId: dailyTaskId, title: "Đọc Docs mỗi ngày" }],
    });
    const restoredDaily = await Task.findById(dailyTaskId).lean();
    expect(restoredDaily?.isArchived).toBe(false);
  });
});
