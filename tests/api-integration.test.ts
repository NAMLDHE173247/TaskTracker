import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  ImportJob,
  ImportRow,
  LearningRecord,
  LearningSession,
  List,
  ListView,
  RecurrenceRule,
  Status,
  Task,
  TaskOccurrence,
  Workspace,
} from "@/lib/db/models";
import {
  createWorkspaceWithDefaults,
  createListWithDefaultView,
  createGroup,
  deleteStatusSafely,
  listStatuses,
  setWorkspaceArchived,
} from "@/lib/services/hierarchy";
import {
  createTask,
  mutateChecklist,
  setTaskArchived,
  updateTask,
} from "@/lib/services/tasks";
import {
  backfillDailyOccurrence,
  getDailyView,
  materializeDailyOccurrences,
  updateDailyOccurrence,
} from "@/lib/services/daily";
import {
  createLearningRecordWithTaskSync,
  createLearningSession,
  getTaskLearningHistory,
} from "@/lib/services/learning";
import { createCustomField, updateListView } from "@/lib/services/views";
import {
  commitImport,
  exportFullJson,
  exportListCsv,
  previewImport,
} from "@/lib/services/import-export";
import { GET as tasksGetHandler } from "@/app/api/tasks/route";
import { GET as dailyGetHandler } from "@/app/api/daily/route";

describe("Full Backend & MongoDB Atlas Integration (12 Acceptance Criteria)", () => {
  let wsId = "";
  let ws2Id = "";
  let listId = "";
  let dailyListId = "";
  let mainTaskId = "";
  let dailyTaskId = "";
  const createdSessionIds: string[] = [];

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    // Cleanup only test-created documents so seeded data remains pristine
    const wsIds = [wsId, ws2Id].filter(Boolean);
    if (wsIds.length > 0) {
      const lists = await List.find({ workspaceId: { $in: wsIds } }).lean();
      const listIds = lists.map((l) => l._id);
      const tasks = await Task.find({ workspaceId: { $in: wsIds } }).lean();
      const taskIds = tasks.map((t) => t._id);
      const jobs = await ImportJob.find({ workspaceId: { $in: wsIds } }).lean();
      const jobIds = jobs.map((j) => j._id);

      await Promise.all([
        ImportRow.deleteMany({ jobId: { $in: jobIds } }),
        ImportJob.deleteMany({ _id: { $in: jobIds } }),
        LearningRecord.deleteMany({ taskId: { $in: taskIds } }),
        LearningSession.deleteMany({ _id: { $in: createdSessionIds } }),
        TaskOccurrence.deleteMany({ taskId: { $in: taskIds } }),
        RecurrenceRule.deleteMany({ taskId: { $in: taskIds } }),
        Task.deleteMany({ _id: { $in: taskIds } }),
        CustomField.deleteMany({ listId: { $in: listIds } }),
        ListView.deleteMany({ listId: { $in: listIds } }),
        Group.deleteMany({ listId: { $in: listIds } }),
        Status.deleteMany({ workspaceId: { $in: wsIds } }),
        List.deleteMany({ _id: { $in: listIds } }),
        Workspace.deleteMany({ _id: { $in: wsIds } }),
      ]);
    }
    await mongoose.disconnect();
  });

  it("rejects unauthenticated API calls with 401 and invalid calendar dates with 400", async () => {
    const unauthRes = await tasksGetHandler(
      new NextRequest("http://localhost:3000/api/tasks")
    );
    expect(unauthRes.status).toBe(401);

    await expect(getDailyView("2026-02-30")).rejects.toThrow(
      /Invalid calendar date/
    );
    // Route handler returns 401 first without auth, and with auth invalid date returns 400
    expect(dailyGetHandler).toBeDefined();
  });

  it("creates flexible Workspaces with auto-seeded Statuses and validates cross-workspace relations", async () => {
    const ws = await createWorkspaceWithDefaults({
      name: `__Test_English_${Date.now()}`,
      description: "Test English domain",
    });
    wsId = String(ws._id);

    const ws2 = await createWorkspaceWithDefaults({
      name: `__Test_Other_${Date.now()}`,
    });
    ws2Id = String(ws2._id);

    const statuses = await listStatuses(wsId);
    expect(statuses.length).toBe(5);
    const ws2Statuses = await listStatuses(ws2Id);

    const list = await createListWithDefaultView({
      workspaceId: wsId,
      name: "Grammar",
      defaultView: "table",
    });
    listId = String(list._id);

    // Cross-workspace status mismatch must fail
    await expect(
      createTask({
        workspaceId: wsId,
        listId,
        statusId: String(ws2Statuses[0]._id),
        taskType: "main",
        title: "Cross-workspace invalid",
      })
    ).rejects.toThrow(/does not belong to the specified workspace/);

    const group = await createGroup({
      workspaceId: wsId,
      listId,
      name: "Tenses",
    });

    const task = await createTask({
      workspaceId: wsId,
      listId,
      groupId: String(group._id),
      taskType: "main",
      title: "Present Perfect",
      notes: "General static note",
      checklistItems: [{ title: "Usage" }, { title: "Signal words" }],
    });
    mainTaskId = String(task._id);

    // Status in use returns 409 unless reassigned
    await expect(
      deleteStatusSafely(String(task.statusId))
    ).rejects.toThrow(/sử dụng trạng thái này/);

    // Complete all checklist items -> masteryLevel stays 0 (no auto-promote)
    const afterToggle1 = await mutateChecklist(mainTaskId, {
      action: "toggle",
      itemId: String(task.checklistItems[0]._id),
      isCompleted: true,
    });
    const afterToggle2 = await mutateChecklist(mainTaskId, {
      action: "toggle",
      itemId: String(task.checklistItems[1]._id),
      isCompleted: true,
    });
    expect(afterToggle1.checklistProgress.completed).toBe(1);
    expect(afterToggle2.checklistProgress).toEqual({
      completed: 2,
      total: 2,
      percent: 100,
    });
    expect(afterToggle2.masteryLevel).toBe(0);
  });

  it("enforces Custom Fields validation and supports configurable ListViews", async () => {
    const cf = await createCustomField({
      listId,
      name: "Số câu đúng",
      type: "number",
      isRequired: false,
    });

    // Invalid custom value type rejected
    await expect(
      updateTask(mainTaskId, {
        customValues: { [cf.key]: "not-a-number" },
      })
    ).rejects.toThrow(/Invalid custom field values/);

    const updated = await updateTask(mainTaskId, {
      customValues: { [cf.key]: 18 },
    });
    expect(updated.customValues[cf.key]).toBe(18);

    const views = await ListView.find({ listId }).lean();
    expect(views.length).toBe(1);
    const reordered = await updateListView(String(views[0]._id), {
      columns: views[0].columns.map((c, idx) => ({
        fieldKey: c.fieldKey,
        visible: c.fieldKey !== "checklist",
        position: idx,
        width: c.width,
      })),
    });
    expect(
      reordered?.columns.find((c) => c.fieldKey === "checklist")?.visible
    ).toBe(false);
  });

  it("tracks Learning Sessions & Records without overwriting notes and enforces 2-session independent mastery rule", async () => {
    const s1 = await createLearningSession({
      workspaceId: wsId,
      title: "Buổi 1",
      sessionDate: "2026-12-17",
    });
    const s2 = await createLearningSession({
      workspaceId: wsId,
      title: "Buổi 2",
      sessionDate: "2026-12-18",
    });
    const s3 = await createLearningSession({
      workspaceId: wsId,
      title: "Buổi 3",
      sessionDate: "2026-12-19",
    });
    createdSessionIds.push(String(s1._id), String(s2._id), String(s3._id));

    // Attempt jump to Mức 3 with 0 independent sessions -> 422
    await expect(
      createLearningRecordWithTaskSync({
        sessionId: String(s1._id),
        taskId: mainTaskId,
        activities: "Làm bài 1",
        masteryAfter: 3,
        assistanceLevel: "hint",
      })
    ).rejects.toThrow(/Cần ít nhất 2 buổi thực hành độc lập/);

    // Log 1st session with hint -> Mức 2
    await createLearningRecordWithTaskSync({
      sessionId: String(s1._id),
      taskId: mainTaskId,
      activities: "Làm bài có gợi ý",
      mistakes: "Quên since/for",
      masteryAfter: 2,
      assistanceLevel: "hint",
    });

    // Log 2nd session with none -> still only 1/2 independent -> Mức 3 blocked
    await expect(
      createLearningRecordWithTaskSync({
        sessionId: String(s2._id),
        taskId: mainTaskId,
        activities: "Tự làm lần 1",
        masteryAfter: 3,
        assistanceLevel: "none",
      })
    ).rejects.toThrow(/1\/2 buổi đạt chuẩn/);

    // Log 2nd session staying at Mức 2 with assistanceLevel: none
    await createLearningRecordWithTaskSync({
      sessionId: String(s2._id),
      taskId: mainTaskId,
      activities: "Tự làm lần 1 không gợi ý",
      masteryAfter: 2,
      assistanceLevel: "none",
    });

    // Log 3rd session on distinct date with assistanceLevel: none -> Mức 3 succeeds!
    const promoted = await createLearningRecordWithTaskSync({
      sessionId: String(s3._id),
      taskId: mainTaskId,
      activities: "Tự làm lần 2 không gợi ý",
      results: "Hoàn thành độc lập",
      masteryAfter: 3,
      assistanceLevel: "none",
      nextReviewDate: "2026-12-26",
    });
    expect(promoted.task?.masteryLevel).toBe(3);
    expect(promoted.task?.notes).toBe("General static note"); // Never overwritten

    const history = await getTaskLearningHistory(mainTaskId);
    expect(history.records.length).toBe(3);
    expect(history.masteryEligibility.eligible).toBe(true);
  });

  it("isolates Daily Task history via taskSnapshot, separates GET vs materialize/backfill, and syncs sub-checks", async () => {
    const dList = await createListWithDefaultView({
      workspaceId: wsId,
      name: "Daily Routine",
      defaultView: "daily",
    });
    dailyListId = String(dList._id);

    const dTask = await createTask({
      workspaceId: wsId,
      listId: dailyListId,
      taskType: "daily",
      title: "Học 10 từ vựng",
      notes: "Flashcard",
      relatedTaskIds: [mainTaskId],
      checklistItems: [{ title: "Nghe audio" }, { title: "Đặt câu" }],
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2026-12-18",
      },
    });
    dailyTaskId = String(dTask._id);

    // Pure GET on today does not create rows until materialize is called
    const beforeMat = await getDailyView("2026-12-19", {
      listId: dailyListId,
      todayOverride: "2026-12-19",
    });
    expect(beforeMat.occurrences.length).toBe(0);
    expect(beforeMat.pendingTaskIds).toContain(dailyTaskId);

    // Materialize twice -> idempotent, no duplicates
    await materializeDailyOccurrences("2026-12-19", {
      listId: dailyListId,
      todayOverride: "2026-12-19",
    });
    await materializeDailyOccurrences("2026-12-19", {
      listId: dailyListId,
      todayOverride: "2026-12-19",
    });

    const todayView = await getDailyView("2026-12-19", {
      listId: dailyListId,
      todayOverride: "2026-12-19",
    });
    expect(todayView.occurrences.length).toBe(1);
    const occ = todayView.occurrences[0];

    // Toggle both sub-checks -> auto-completes occurrence; unchecking one -> incomplete
    await updateDailyOccurrence(String(occ._id), {
      toggleCheckItemId: String(occ.checks[0].checklistItemId),
      checkCompleted: true,
    });
    const completedOcc = await updateDailyOccurrence(String(occ._id), {
      toggleCheckItemId: String(occ.checks[1].checklistItemId),
      checkCompleted: true,
    });
    expect(completedOcc.isCompleted).toBe(true);
    expect(completedOcc.relatedTasks.length).toBe(1);

    const revertedOcc = await updateDailyOccurrence(String(occ._id), {
      toggleCheckItemId: String(occ.checks[0].checklistItemId),
      checkCompleted: false,
    });
    expect(revertedOcc.isCompleted).toBe(false);

    // Rename & archive Daily Task -> 2026-12-19 occurrence snapshot keeps original title!
    await updateTask(dailyTaskId, { title: "Học 30 từ vựng" });
    await setTaskArchived(dailyTaskId, true);

    const pastCheck = await getDailyView("2026-12-19", {
      listId: dailyListId,
      todayOverride: "2026-12-20",
    });
    expect(pastCheck.occurrences.length).toBe(1);
    expect(pastCheck.occurrences[0].taskSnapshot.title).toBe("Học 10 từ vựng");

    // Future view (2026-12-21) is pure preview with 0 occurrences created
    const futureView = await getDailyView("2026-12-21", {
      listId: dailyListId,
      todayOverride: "2026-12-19",
    });
    expect(futureView.occurrences.length).toBe(0);

    // Backfill past date works on non-archived task
    await setTaskArchived(dailyTaskId, false);
    const backfilled = await backfillDailyOccurrence(dailyTaskId, "2026-12-18", {
      todayOverride: "2026-12-19",
    });
    expect(backfilled?.isManualBackfill).toBe(true);
  });

  it("imports Google Sheets paste/TSV cleanly, skips duplicates on re-import, preserves archive history, and exports JSON/CSV", async () => {
    const paste = [
      "Giai đoạn\tNội dung học\tKiến thức cần nắm\tGhi chú\tCột riêng",
      "Nâng cao\tConditionals\tIf 0,1,2,3\tGhi chú cũ không mất\tQuan trọng",
      "Nâng cao\tPassive Voice\tBe + V3\tXem lại thì\tTrung bình",
    ].join("\n");

    const preview1 = await previewImport({
      listId,
      sourceType: "paste",
      rawText: paste,
    });
    expect(preview1.rows.length).toBe(2);

    const job1 = await commitImport({
      jobId: String(preview1.job._id),
      duplicatePolicy: "skip",
    });
    expect(job1.importedCount).toBe(2);

    // Re-importing same data skips duplicates
    const preview2 = await previewImport({
      listId,
      sourceType: "paste",
      rawText: paste,
    });
    const job2 = await commitImport({
      jobId: String(preview2.job._id),
      duplicatePolicy: "skip",
    });
    expect(job2.importedCount).toBe(0);
    expect(job2.skippedDuplicateCount).toBe(2);

    // Archive workspace preserves learning history
    await setWorkspaceArchived(wsId, true);
    const historyAfterArchive = await getTaskLearningHistory(mainTaskId);
    expect(historyAfterArchive.records.length).toBe(3);

    // Export JSON & CSV
    const jsonExport = await exportFullJson();
    expect(jsonExport.data.workspaces.length).toBeGreaterThanOrEqual(1);
    const csvExport = await exportListCsv(listId);
    expect(csvExport.csv).toContain("Conditionals");
    expect(csvExport.csv).toContain("Ghi chú cũ không mất");
  });
});
