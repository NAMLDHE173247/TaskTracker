import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  List,
  ListView,
  RecurrenceRule,
  Status,
  Task,
  TaskOccurrence,
  Workspace,
} from "@/lib/db/models";
import {
  createListWithDefaultView,
  createWorkspaceWithDefaults,
} from "@/lib/services/hierarchy";
import { createTask, updateTask } from "@/lib/services/tasks";
import {
  backfillDailyOccurrence,
  getDailyView,
  materializeDailyOccurrences,
  updateDailyOccurrence,
} from "@/lib/services/daily";

describe("Daily Service Baseline Behavior", () => {
  let wsId = "";
  let listId = "";
  let dailyTaskAId = "";
  let dailyTaskBId = "";
  let weeklyTaskId = "";

  const TODAY = "2099-05-10"; // Sunday (0)
  const YESTERDAY = "2099-05-09"; // Saturday (6)
  const TOMORROW = "2099-05-11"; // Monday (1)

  beforeAll(async () => {
    await connectDB();
    const ws = await createWorkspaceWithDefaults({
      name: `__test_daily_baseline_${Date.now()}`,
    });
    wsId = String(ws._id);

    const list = await createListWithDefaultView({
      workspaceId: wsId,
      name: "Daily Baseline List",
      defaultView: "daily",
    });
    listId = String(list._id);

    const taskA = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "Morning Routine",
      notes: "Initial notes A",
      startTime: "07:00",
      endTime: "07:30",
      checklistItems: [{ title: "Step 1" }, { title: "Step 2" }],
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2099-05-01",
      },
    });
    dailyTaskAId = String(taskA._id);

    const taskB = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "Evening Review",
      notes: "Initial notes B",
      startTime: "20:00",
      endTime: "20:30",
      recurrence: {
        frequency: "daily",
        interval: 1,
        startDate: "2099-05-01",
      },
    });
    dailyTaskBId = String(taskB._id);

    const taskW = await createTask({
      workspaceId: wsId,
      listId,
      taskType: "daily",
      title: "Monday Focus",
      startTime: "09:00",
      endTime: "10:00",
      recurrence: {
        frequency: "weekly",
        interval: 1,
        daysOfWeek: [1], // Monday only
        startDate: "2099-05-01",
      },
    });
    weeklyTaskId = String(taskW._id);
  });

  afterAll(async () => {
    if (wsId) {
      const lists = await List.find({ workspaceId: wsId }).lean();
      const listIds = lists.map((l) => l._id);
      const tasks = await Task.find({ workspaceId: wsId }).lean();
      const taskIds = tasks.map((t) => t._id);

      await Promise.all([
        TaskOccurrence.deleteMany({ taskId: { $in: taskIds } }),
        RecurrenceRule.deleteMany({ taskId: { $in: taskIds } }),
        Task.deleteMany({ _id: { $in: taskIds } }),
        ListView.deleteMany({ listId: { $in: listIds } }),
        Status.deleteMany({ workspaceId: wsId }),
        List.deleteMany({ _id: { $in: listIds } }),
        Workspace.deleteMany({ _id: wsId }),
      ]);
    }
    await mongoose.disconnect();
  });

  it("does not write DB on getDailyView for today/past/future before materialize", async () => {
    const beforeToday = await getDailyView(TODAY, {
      listId,
      todayOverride: TODAY,
    });
    expect(beforeToday.mode).toBe("today");
    expect(beforeToday.occurrences).toHaveLength(0);
    expect(beforeToday.pendingTaskIds.sort()).toEqual(
      [dailyTaskAId, dailyTaskBId].sort()
    );
    expect(beforeToday.summary).toEqual({ completedCount: 0, totalCount: 0 });

    const beforeFuture = await getDailyView(TOMORROW, {
      listId,
      todayOverride: TODAY,
    });
    expect(beforeFuture.mode).toBe("future");
    expect(beforeFuture.occurrences).toHaveLength(0);
    expect(beforeFuture.plannedTasks.map((p) => p.title)).toEqual([
      "Morning Routine",
      "Monday Focus",
      "Evening Review",
    ]);
    expect(beforeFuture.summary).toEqual({ completedCount: 0, totalCount: 3 });

    const beforePast = await getDailyView(YESTERDAY, {
      listId,
      todayOverride: TODAY,
    });
    expect(beforePast.mode).toBe("past");
    expect(beforePast.occurrences).toHaveLength(0);
    expect(beforePast.missedEligibleTasks).toHaveLength(2);
    expect(beforePast.summary).toEqual({ completedCount: 0, totalCount: 0 });

    const occCount = await TaskOccurrence.countDocuments({ listId });
    expect(occCount).toBe(0);
  });

  it("materializes today idempotently even under concurrent calls and rejects non-today materialize", async () => {
    await expect(
      materializeDailyOccurrences(YESTERDAY, { listId, todayOverride: TODAY })
    ).rejects.toThrow(/Auto-materialize/);

    await expect(
      materializeDailyOccurrences(TOMORROW, { listId, todayOverride: TODAY })
    ).rejects.toThrow(/Auto-materialize/);

    const [res1, res2] = await Promise.all([
      materializeDailyOccurrences(TODAY, { listId, todayOverride: TODAY }),
      materializeDailyOccurrences(TODAY, { listId, todayOverride: TODAY }),
    ]);

    expect(res1.materializedCount).toBe(2);
    expect(res2.materializedCount).toBe(2);

    const occs = await TaskOccurrence.find({
      listId,
      occurrenceDate: TODAY,
    }).lean();
    expect(occs).toHaveLength(2);

    const afterToday = await getDailyView(TODAY, {
      listId,
      todayOverride: TODAY,
    });
    expect(afterToday.pendingTaskIds).toHaveLength(0);
    expect(afterToday.occurrences.map((o) => o.taskSnapshot.title)).toEqual([
      "Morning Routine",
      "Evening Review",
    ]);
  });

  it("syncs sub-checks and full completion on updateDailyOccurrence", async () => {
    const view = await getDailyView(TODAY, { listId, todayOverride: TODAY });
    const morning = view.occurrences.find(
      (o) => String(o.taskId) === dailyTaskAId
    )!;
    const evening = view.occurrences.find(
      (o) => String(o.taskId) === dailyTaskBId
    )!;

    // Toggle sub-checks one by one
    const c1 = await updateDailyOccurrence(String(morning._id), {
      toggleCheckItemId: String(morning.checks[0].checklistItemId),
      checkCompleted: true,
    });
    expect(c1.isCompleted).toBe(false);

    const c2 = await updateDailyOccurrence(String(morning._id), {
      toggleCheckItemId: String(morning.checks[1].checklistItemId),
      checkCompleted: true,
    });
    expect(c2.isCompleted).toBe(true);
    expect(c2.completedAt).not.toBeNull();

    // Unchecking one reverts occurrence completion
    const reverted = await updateDailyOccurrence(String(morning._id), {
      toggleCheckItemId: String(morning.checks[0].checklistItemId),
      checkCompleted: false,
    });
    expect(reverted.isCompleted).toBe(false);

    // Direct toggle & note update on occurrence without sub-checks
    const doneB = await updateDailyOccurrence(String(evening._id), {
      isCompleted: true,
      note: "Done well",
    });
    expect(doneB.isCompleted).toBe(true);
    expect(doneB.note).toBe("Done well");
  });

  it("preserves materialized snapshot when template task is updated later", async () => {
    await updateTask(dailyTaskAId, {
      title: "Morning Routine v2",
      startTime: "07:15",
    });

    // Re-materializing today must NOT overwrite existing snapshot
    await materializeDailyOccurrences(TODAY, { listId, todayOverride: TODAY });

    const view = await getDailyView(TODAY, { listId, todayOverride: TODAY });
    const morning = view.occurrences.find(
      (o) => String(o.taskId) === dailyTaskAId
    )!;
    expect(morning.taskSnapshot.title).toBe("Morning Routine");
    expect(morning.taskSnapshot.startTime).toBe("07:00");
  });

  it("supports idempotent past backfill and rejects backfill for today/future", async () => {
    await expect(
      backfillDailyOccurrence(weeklyTaskId, TODAY, { todayOverride: TODAY })
    ).rejects.toThrow(/quá khứ/);

    const bf1 = await backfillDailyOccurrence(dailyTaskBId, YESTERDAY, {
      todayOverride: TODAY,
    });
    const bf2 = await backfillDailyOccurrence(dailyTaskBId, YESTERDAY, {
      todayOverride: TODAY,
    });

    expect(bf1?.isManualBackfill).toBe(true);
    expect(String(bf1?._id)).toBe(String(bf2?._id));

    const pastView = await getDailyView(YESTERDAY, {
      listId,
      todayOverride: TODAY,
    });
    expect(pastView.occurrences).toHaveLength(1);
    expect(pastView.missedEligibleTasks).toHaveLength(1);
    expect(String(pastView.missedEligibleTasks[0]._id)).toBe(dailyTaskAId);
  });
});
