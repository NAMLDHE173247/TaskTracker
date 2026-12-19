import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  List,
  RecurrenceRule,
  Task,
  TaskOccurrence,
  Workspace,
} from "@/lib/db/models";
import { getTodayDateString, isValidDateString } from "@/lib/domain/dates";
import { doesRuleMatchDate } from "@/lib/domain/recurrence";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

function assertValidDate(dateStr: string) {
  if (!isValidDateString(dateStr)) {
    throw new BadRequestError(`Invalid calendar date: "${dateStr}"`);
  }
}

async function findMatchingActiveDailyTasks(dateStr: string, listId?: string) {
  const taskFilter: Record<string, unknown> = {
    taskType: "daily",
    isArchived: false,
  };
  if (listId) {
    if (!isValidObjectId(listId)) {
      throw new BadRequestError("Invalid listId ObjectId");
    }
    taskFilter.listId = listId;
  }

  const dailyTasks = await Task.find(taskFilter)
    .sort({ position: 1, createdAt: 1 })
    .lean();
  if (dailyTasks.length === 0) return [];

  const rules = await RecurrenceRule.find({
    taskId: { $in: dailyTasks.map((t) => t._id) },
    isActive: true,
  }).lean();
  const ruleMap = new Map(rules.map((r) => [String(r.taskId), r]));

  return dailyTasks
    .filter((task) => {
      const rule = ruleMap.get(String(task._id));
      return rule ? doesRuleMatchDate(rule, dateStr) : false;
    })
    .map((task) => ({
      task,
      rule: ruleMap.get(String(task._id))!,
    }));
}

async function buildSnapshotForTask(task: {
  title: string;
  notes: string;
  workspaceId: unknown;
  listId: unknown;
  startTime?: string | null;
  endTime?: string | null;
}) {
  const [ws, list] = await Promise.all([
    Workspace.findById(task.workspaceId).select("name").lean(),
    List.findById(task.listId).select("name").lean(),
  ]);
  return {
    title: task.title,
    notes: task.notes ?? "",
    workspaceName: ws?.name ?? "Workspace",
    listName: list?.name ?? "List",
    startTime: task.startTime ?? null,
    endTime: task.endTime ?? null,
  };
}

async function upsertOccurrenceIdempotent(
  task: {
    _id: mongoose.Types.ObjectId;
    workspaceId: mongoose.Types.ObjectId;
    listId: mongoose.Types.ObjectId;
    title: string;
    notes: string;
    startTime?: string | null;
    endTime?: string | null;
    checklistItems: Array<{
      _id: mongoose.Types.ObjectId;
      title: string;
      position: number;
    }>;
  },
  dateStr: string,
  isManualBackfill: boolean
) {
  const taskSnapshot = await buildSnapshotForTask(task);
  const checks = task.checklistItems.map((item, idx) => ({
    checklistItemId: item._id,
    title: item.title,
    position: item.position ?? idx,
    isCompleted: false,
    completedAt: null,
  }));

  try {
    return await TaskOccurrence.findOneAndUpdate(
      { taskId: task._id, occurrenceDate: dateStr },
      {
        $setOnInsert: {
          taskId: task._id,
          workspaceId: task.workspaceId,
          listId: task.listId,
          occurrenceDate: dateStr,
          isManualBackfill,
          taskSnapshot,
          isCompleted: false,
          completedAt: null,
          checks,
          note: "",
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();
  } catch (err) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return TaskOccurrence.findOne({
        taskId: task._id,
        occurrenceDate: dateStr,
      }).lean();
    }
    throw err;
  }
}

export async function getDailyView(
  dateStr: string,
  options?: { listId?: string; todayOverride?: string }
) {
  assertValidDate(dateStr);
  await connectDB();

  const today = options?.todayOverride || getTodayDateString();
  const mode: "past" | "today" | "future" =
    dateStr < today ? "past" : dateStr === today ? "today" : "future";

  const occFilter: Record<string, unknown> = { occurrenceDate: dateStr };
  if (options?.listId) {
    if (!isValidObjectId(options.listId)) {
      throw new BadRequestError("Invalid listId ObjectId");
    }
    occFilter.listId = options.listId;
  }

  const occurrences = await TaskOccurrence.find(occFilter)
    .sort({ createdAt: 1 })
    .lean();

  const occTaskIds = occurrences.map((o) => o.taskId);
  const parentTasks =
    occTaskIds.length > 0
      ? await Task.find({ _id: { $in: occTaskIds } })
          .select("_id relatedTaskIds isArchived")
          .lean()
      : [];
  const parentMap = new Map(parentTasks.map((t) => [String(t._id), t]));

  const relatedIds = Array.from(
    new Set(
      parentTasks.flatMap((t) => (t.relatedTaskIds ?? []).map((id) => String(id)))
    )
  );
  const relatedDocs =
    relatedIds.length > 0
      ? await Task.find({ _id: { $in: relatedIds } })
          .select("_id title masteryLevel nextReviewDate listId workspaceId")
          .lean()
      : [];
  const relatedDocMap = new Map(relatedDocs.map((d) => [String(d._id), d]));

  const enrichedOccurrences = occurrences
    .map((occ) => {
      const parent = parentMap.get(String(occ.taskId));
      const relatedTasks = (parent?.relatedTaskIds ?? [])
        .map((rid) => relatedDocMap.get(String(rid)))
        .filter(Boolean);
      return {
        ...occ,
        parentArchived: parent?.isArchived ?? false,
        relatedTasks,
      };
    })
    .sort((a, b) => {
      const ta = a.taskSnapshot.startTime || "99:99";
      const tb = b.taskSnapshot.startTime || "99:99";
      if (ta !== tb) return ta.localeCompare(tb);
      return 0;
    });

  const existingTaskIdSet = new Set(occurrences.map((o) => String(o.taskId)));
  const matchingActive = await findMatchingActiveDailyTasks(
    dateStr,
    options?.listId
  );
  const missingMatches = matchingActive.filter(
    ({ task }) => !existingTaskIdSet.has(String(task._id))
  );

  const pendingTaskIds =
    mode === "today" ? missingMatches.map(({ task }) => String(task._id)) : [];

  const missedEligibleTasks =
    mode === "past"
      ? missingMatches.map(({ task }) => ({
          _id: task._id,
          title: task.title,
          workspaceId: task.workspaceId,
          listId: task.listId,
        }))
      : [];

  let plannedTasks: Array<{
    taskId: unknown;
    title: string;
    notes: string;
    workspaceName: string;
    listName: string;
    startTime: string | null;
    endTime: string | null;
    frequency: string;
    checklistCount: number;
  }> = [];

  if (mode === "future" && missingMatches.length > 0) {
    plannedTasks = (
      await Promise.all(
        missingMatches.map(async ({ task, rule }) => {
          const snap = await buildSnapshotForTask(task);
          return {
            taskId: task._id,
            title: snap.title,
            notes: snap.notes,
            workspaceName: snap.workspaceName,
            listName: snap.listName,
            startTime: snap.startTime,
            endTime: snap.endTime,
            frequency: rule.frequency,
            checklistCount: task.checklistItems.length,
          };
        })
      )
    ).sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
  }

  const completedCount = enrichedOccurrences.filter((o) => o.isCompleted).length;
  const totalCount =
    mode === "future"
      ? enrichedOccurrences.length + plannedTasks.length
      : enrichedOccurrences.length;

  return {
    date: dateStr,
    today,
    mode,
    occurrences: enrichedOccurrences,
    pendingTaskIds,
    missedEligibleTasks,
    plannedTasks,
    summary: {
      completedCount,
      totalCount,
    },
  };
}

export async function materializeDailyOccurrences(
  dateStr: string,
  options?: { listId?: string; todayOverride?: string }
) {
  assertValidDate(dateStr);
  const today = options?.todayOverride || getTodayDateString();
  if (dateStr !== today) {
    throw new BadRequestError(
      "Auto-materialize chỉ áp dụng cho ngày hiện tại. Ngày quá khứ dùng backfill thủ công."
    );
  }

  await connectDB();
  const matching = await findMatchingActiveDailyTasks(dateStr, options?.listId);

  const materialized = [];
  for (const { task } of matching) {
    const occ = await upsertOccurrenceIdempotent(task, dateStr, false);
    if (occ) materialized.push(occ);
  }

  return {
    date: dateStr,
    materializedCount: materialized.length,
  };
}

export async function backfillDailyOccurrence(
  taskId: string,
  dateStr: string,
  options?: { todayOverride?: string }
) {
  if (!isValidObjectId(taskId)) {
    throw new BadRequestError("Invalid taskId ObjectId");
  }
  assertValidDate(dateStr);
  const today = options?.todayOverride || getTodayDateString();
  if (dateStr >= today) {
    throw new BadRequestError(
      "Backfill chỉ dùng cho ngày trong quá khứ (< hôm nay)"
    );
  }

  await connectDB();
  const task = await Task.findById(taskId).lean();
  if (!task || task.taskType !== "daily") {
    throw new NotFoundError("Daily task not found");
  }

  return upsertOccurrenceIdempotent(task, dateStr, true);
}

export async function updateDailyOccurrence(
  occurrenceId: string,
  patch: {
    isCompleted?: boolean;
    note?: string;
    toggleCheckItemId?: string;
    checkCompleted?: boolean;
  }
) {
  if (!isValidObjectId(occurrenceId)) {
    throw new BadRequestError("Invalid occurrenceId ObjectId");
  }
  await connectDB();

  const existing = await TaskOccurrence.findById(occurrenceId).lean();
  if (!existing) throw new NotFoundError("Task occurrence not found");

  let nextChecks = existing.checks.map((c) => ({ ...c }));
  let nextIsCompleted = existing.isCompleted;
  let nextCompletedAt = existing.completedAt;

  if (patch.toggleCheckItemId) {
    const idx = nextChecks.findIndex(
      (c) => String(c.checklistItemId) === patch.toggleCheckItemId
    );
    if (idx === -1) {
      throw new NotFoundError("Daily checklist item not found in occurrence");
    }
    const targetCompleted =
      patch.checkCompleted !== undefined
        ? patch.checkCompleted
        : !nextChecks[idx].isCompleted;
    nextChecks[idx].isCompleted = targetCompleted;
    nextChecks[idx].completedAt = targetCompleted ? new Date() : null;

    // Auto-sync completion when occurrence has checklist
    const allDone = nextChecks.every((c) => c.isCompleted);
    nextIsCompleted = allDone;
    nextCompletedAt = allDone ? new Date() : null;
  } else if (patch.isCompleted !== undefined) {
    nextIsCompleted = patch.isCompleted;
    nextCompletedAt = patch.isCompleted ? new Date() : null;
    if (nextChecks.length > 0) {
      nextChecks = nextChecks.map((c) => ({
        ...c,
        isCompleted: patch.isCompleted!,
        completedAt: patch.isCompleted ? new Date() : null,
      }));
    }
  }

  const updateSet: Record<string, unknown> = {
    checks: nextChecks,
    isCompleted: nextIsCompleted,
    completedAt: nextCompletedAt,
  };
  if (patch.note !== undefined) {
    updateSet.note = patch.note;
  }

  const updated = await TaskOccurrence.findByIdAndUpdate(
    occurrenceId,
    { $set: updateSet },
    { returnDocument: "after" }
  ).lean();

  const parent = await Task.findById(existing.taskId)
    .select("relatedTaskIds")
    .lean();
  const relatedTasks =
    parent && parent.relatedTaskIds.length > 0
      ? await Task.find({ _id: { $in: parent.relatedTaskIds } })
          .select("_id title masteryLevel nextReviewDate listId workspaceId")
          .lean()
      : [];

  return {
    ...updated!,
    relatedTasks,
  };
}
