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

async function loadWorkspaceAndListNameMaps(
  tasks: Array<{ workspaceId: unknown; listId: unknown }>
) {
  const wsIds = Array.from(new Set(tasks.map((t) => String(t.workspaceId))));
  const listIds = Array.from(new Set(tasks.map((t) => String(t.listId))));

  const [workspaces, lists] = await Promise.all([
    wsIds.length > 0
      ? Workspace.find({ _id: { $in: wsIds } })
          .select("_id name")
          .lean()
      : Promise.resolve([]),
    listIds.length > 0
      ? List.find({ _id: { $in: listIds } })
          .select("_id name")
          .lean()
      : Promise.resolve([]),
  ]);

  return {
    wsMap: new Map(workspaces.map((w) => [String(w._id), w.name])),
    listMap: new Map(lists.map((l) => [String(l._id), l.name])),
  };
}

function buildSnapshotFromMaps(
  task: {
    title: string;
    notes: string;
    workspaceId: unknown;
    listId: unknown;
    startTime?: string | null;
    endTime?: string | null;
  },
  wsMap: Map<string, string>,
  listMap: Map<string, string>
) {
  return {
    title: task.title,
    notes: task.notes ?? "",
    workspaceName: wsMap.get(String(task.workspaceId)) ?? "Workspace",
    listName: listMap.get(String(task.listId)) ?? "List",
    startTime: task.startTime ?? null,
    endTime: task.endTime ?? null,
  };
}

async function buildSnapshotForTask(task: {
  title: string;
  notes: string;
  workspaceId: unknown;
  listId: unknown;
  startTime?: string | null;
  endTime?: string | null;
}) {
  const { wsMap, listMap } = await loadWorkspaceAndListNameMaps([task]);
  return buildSnapshotFromMaps(task, wsMap, listMap);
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
  const taskFilter: Record<string, unknown> = {
    taskType: "daily",
    isArchived: false,
  };
  if (options?.listId) {
    if (!isValidObjectId(options.listId)) {
      throw new BadRequestError("Invalid listId ObjectId");
    }
    occFilter.listId = options.listId;
    taskFilter.listId = options.listId;
  }

  const [occurrences, dailyTasks] = await Promise.all([
    TaskOccurrence.find(occFilter).sort({ createdAt: 1 }).lean(),
    Task.find(taskFilter).sort({ position: 1, createdAt: 1 }).lean(),
  ]);

  const parentMap = new Map<
    string,
    {
      _id: unknown;
      relatedTaskIds?: unknown[];
      isArchived: boolean;
    }
  >();
  for (const t of dailyTasks) {
    parentMap.set(String(t._id), {
      _id: t._id,
      relatedTaskIds: t.relatedTaskIds,
      isArchived: t.isArchived,
    });
  }

  const missingParentIds = Array.from(
    new Set(
      occurrences
        .map((o) => String(o.taskId))
        .filter((tid) => !parentMap.has(tid))
    )
  );

  const [extraParents, rules] = await Promise.all([
    missingParentIds.length > 0
      ? Task.find({ _id: { $in: missingParentIds } })
          .select("_id relatedTaskIds isArchived")
          .lean()
      : Promise.resolve([]),
    dailyTasks.length > 0
      ? RecurrenceRule.find({
          taskId: { $in: dailyTasks.map((t) => t._id) },
          isActive: true,
        }).lean()
      : Promise.resolve([]),
  ]);

  for (const p of extraParents) {
    parentMap.set(String(p._id), p);
  }

  const relatedIds = Array.from(
    new Set(
      occurrences.flatMap((o) => {
        const parent = parentMap.get(String(o.taskId));
        return (parent?.relatedTaskIds ?? []).map((id) => String(id));
      })
    )
  );

  const ruleMap = new Map(rules.map((r) => [String(r.taskId), r]));
  const matchingActive = dailyTasks
    .filter((task) => {
      const rule = ruleMap.get(String(task._id));
      return rule ? doesRuleMatchDate(rule, dateStr) : false;
    })
    .map((task) => ({
      task,
      rule: ruleMap.get(String(task._id))!,
    }));

  const existingTaskIdSet = new Set(occurrences.map((o) => String(o.taskId)));
  const missingMatches = matchingActive.filter(
    ({ task }) => !existingTaskIdSet.has(String(task._id))
  );

  const needMaps = mode === "future" && missingMatches.length > 0;
  const [relatedDocs, nameMaps] = await Promise.all([
    relatedIds.length > 0
      ? Task.find({ _id: { $in: relatedIds } })
          .select("_id title masteryLevel nextReviewDate listId workspaceId")
          .lean()
      : Promise.resolve([]),
    needMaps
      ? loadWorkspaceAndListNameMaps(missingMatches.map((m) => m.task))
      : Promise.resolve(null),
  ]);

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

  if (mode === "future" && missingMatches.length > 0 && nameMaps) {
    plannedTasks = missingMatches
      .map(({ task, rule }) => {
        const snap = buildSnapshotFromMaps(task, nameMaps.wsMap, nameMaps.listMap);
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
      .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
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

function enumerateIsoDates(startDate: string, endDate: string): string[] {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  if (end < start) {
    throw new BadRequestError("endDate must be on or after startDate");
  }
  const diffDays = Math.round((end - start) / 86_400_000) + 1;
  if (diffDays > 45) {
    throw new BadRequestError("Range cannot exceed 45 days");
  }
  const out: string[] = [];
  for (let i = 0; i < diffDays; i++) {
    out.push(new Date(start + i * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

export async function getDailyRangeView(
  startDate: string,
  endDate: string,
  options?: { listId?: string; todayOverride?: string }
) {
  assertValidDate(startDate);
  assertValidDate(endDate);
  const dates = enumerateIsoDates(startDate, endDate);
  await connectDB();

  const today = options?.todayOverride || getTodayDateString();
  const occFilter: Record<string, unknown> = {
    occurrenceDate: { $gte: startDate, $lte: endDate },
  };
  const taskFilter: Record<string, unknown> = {
    taskType: "daily",
    isArchived: false,
  };
  if (options?.listId) {
    if (!isValidObjectId(options.listId)) {
      throw new BadRequestError("Invalid listId ObjectId");
    }
    occFilter.listId = options.listId;
    taskFilter.listId = options.listId;
  }

  const [occurrences, dailyTasks] = await Promise.all([
    TaskOccurrence.find(occFilter).sort({ createdAt: 1 }).lean(),
    Task.find(taskFilter).sort({ position: 1, createdAt: 1 }).lean(),
  ]);

  const parentMap = new Map<
    string,
    { _id: unknown; relatedTaskIds?: unknown[]; isArchived: boolean }
  >();
  for (const t of dailyTasks) {
    parentMap.set(String(t._id), {
      _id: t._id,
      relatedTaskIds: t.relatedTaskIds,
      isArchived: t.isArchived,
    });
  }

  const missingParentIds = Array.from(
    new Set(
      occurrences
        .map((o) => String(o.taskId))
        .filter((tid) => !parentMap.has(tid))
    )
  );

  const [extraParents, rules] = await Promise.all([
    missingParentIds.length > 0
      ? Task.find({ _id: { $in: missingParentIds } })
          .select("_id relatedTaskIds isArchived")
          .lean()
      : Promise.resolve([]),
    dailyTasks.length > 0
      ? RecurrenceRule.find({
          taskId: { $in: dailyTasks.map((t) => t._id) },
          isActive: true,
        }).lean()
      : Promise.resolve([]),
  ]);

  for (const p of extraParents) {
    parentMap.set(String(p._id), p);
  }

  const relatedIds = Array.from(
    new Set(
      occurrences.flatMap((o) => {
        const parent = parentMap.get(String(o.taskId));
        return (parent?.relatedTaskIds ?? []).map((id) => String(id));
      })
    )
  );

  const [relatedDocs, nameMaps] = await Promise.all([
    relatedIds.length > 0
      ? Task.find({ _id: { $in: relatedIds } })
          .select("_id title masteryLevel nextReviewDate listId workspaceId")
          .lean()
      : Promise.resolve([]),
    dailyTasks.length > 0
      ? loadWorkspaceAndListNameMaps(dailyTasks)
      : Promise.resolve({
          wsMap: new Map<string, string>(),
          listMap: new Map<string, string>(),
        }),
  ]);

  const relatedDocMap = new Map(relatedDocs.map((d) => [String(d._id), d]));
  const ruleMap = new Map(rules.map((r) => [String(r.taskId), r]));
  const occByDate = new Map<string, typeof occurrences>();
  for (const occ of occurrences) {
    const list = occByDate.get(occ.occurrenceDate) || [];
    list.push(occ);
    occByDate.set(occ.occurrenceDate, list);
  }

  const days: Record<
    string,
    Awaited<ReturnType<typeof getDailyView>>
  > = {};

  for (const dateStr of dates) {
    const mode: "past" | "today" | "future" =
      dateStr < today ? "past" : dateStr === today ? "today" : "future";
    const dayOccs = occByDate.get(dateStr) || [];
    const existingTaskIdSet = new Set(dayOccs.map((o) => String(o.taskId)));

    const matchingActive = dailyTasks
      .filter((task) => {
        const rule = ruleMap.get(String(task._id));
        return rule ? doesRuleMatchDate(rule, dateStr) : false;
      })
      .map((task) => ({ task, rule: ruleMap.get(String(task._id))! }));

    const missingMatches = matchingActive.filter(
      ({ task }) => !existingTaskIdSet.has(String(task._id))
    );

    const enrichedOccurrences = dayOccs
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
      .sort((a, b) =>
        (a.taskSnapshot.startTime || "99:99").localeCompare(
          b.taskSnapshot.startTime || "99:99"
        )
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
    const plannedTasks =
      mode === "future"
        ? missingMatches
            .map(({ task, rule }) => {
              const snap = buildSnapshotFromMaps(
                task,
                nameMaps.wsMap,
                nameMaps.listMap
              );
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
            .sort((a, b) =>
              (a.startTime || "99:99").localeCompare(b.startTime || "99:99")
            )
        : [];

    const completedCount = enrichedOccurrences.filter(
      (o) => o.isCompleted
    ).length;
    const totalCount =
      mode === "future"
        ? enrichedOccurrences.length + plannedTasks.length
        : enrichedOccurrences.length;

    days[dateStr] = {
      date: dateStr,
      today,
      mode,
      occurrences: enrichedOccurrences,
      pendingTaskIds,
      missedEligibleTasks,
      plannedTasks,
      summary: { completedCount, totalCount },
    };
  }

  return { startDate, endDate, today, days };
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
  if (matching.length === 0) {
    return { date: dateStr, materializedCount: 0 };
  }

  const existingOccs = await TaskOccurrence.find({
    taskId: { $in: matching.map(({ task }) => task._id) },
    occurrenceDate: dateStr,
  })
    .select("taskId")
    .lean();
  const existingSet = new Set(existingOccs.map((o) => String(o.taskId)));
  const missing = matching.filter(({ task }) => !existingSet.has(String(task._id)));

  if (missing.length > 0) {
    const { wsMap, listMap } = await loadWorkspaceAndListNameMaps(
      missing.map(({ task }) => task)
    );
    const bulkOps = missing.map(({ task }) => {
      const taskSnapshot = buildSnapshotFromMaps(task, wsMap, listMap);
      const checks = task.checklistItems.map((item, idx) => ({
        checklistItemId: item._id,
        title: item.title,
        position: item.position ?? idx,
        isCompleted: false,
        completedAt: null,
      }));
      return {
        updateOne: {
          filter: { taskId: task._id, occurrenceDate: dateStr },
          update: {
            $setOnInsert: {
              taskId: task._id,
              workspaceId: task.workspaceId,
              listId: task.listId,
              occurrenceDate: dateStr,
              isManualBackfill: false,
              taskSnapshot,
              isCompleted: false,
              completedAt: null,
              checks,
              note: "",
            },
          },
          upsert: true,
        },
      };
    });

    try {
      await TaskOccurrence.bulkWrite(bulkOps, { ordered: false });
    } catch (err) {
      const bulkErr = err as {
        code?: number;
        writeErrors?: Array<{ code?: number }>;
      };
      const allDuplicateKeys =
        bulkErr?.code === 11000 ||
        (Array.isArray(bulkErr?.writeErrors) &&
          bulkErr.writeErrors.length > 0 &&
          bulkErr.writeErrors.every((we) => we?.code === 11000));
      if (!allDuplicateKeys) {
        throw err;
      }
    }
  }

  return {
    date: dateStr,
    materializedCount: matching.length,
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
