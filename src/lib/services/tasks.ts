import mongoose from "mongoose";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  LearningRecord,
  LearningSession,
  List,
  RecurrenceRule,
  Status,
  Task,
} from "@/lib/db/models";
import { validateCustomValues } from "@/lib/domain/custom-fields";
import { evaluateMasteryPromotion, type AssistanceLevel } from "@/lib/domain/mastery";
import { computeChecklistProgress } from "@/lib/domain/progress";
import { isValidObjectId } from "@/lib/domain/validation";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableError,
} from "@/lib/services/errors";

function assertObjectId(id: string, label: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError(`Invalid ${label} ObjectId`);
  }
}

async function validateRelatedTasks(
  relatedIds: string[] | undefined,
  selfId?: string
) {
  if (!relatedIds || relatedIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(relatedIds));
  if (selfId && uniqueIds.includes(selfId)) {
    throw new BadRequestError("Task cannot link to itself in relatedTaskIds");
  }
  const foundCount = await Task.countDocuments({
    _id: { $in: uniqueIds },
  });
  if (foundCount !== uniqueIds.length) {
    throw new BadRequestError("One or more relatedTaskIds do not exist");
  }
  return uniqueIds;
}

export async function getTaskMasteryEvidence(taskId: string) {
  const records = await LearningRecord.find({
    taskId,
    isArchived: false,
  })
    .select("sessionId assistanceLevel")
    .lean();

  if (records.length === 0) return [];

  const sessionIds = Array.from(
    new Set(records.map((r) => String(r.sessionId)))
  );
  const sessions = await LearningSession.find({
    _id: { $in: sessionIds },
    isArchived: false,
  })
    .select("_id sessionDate")
    .lean();
  const dateBySession = new Map(
    sessions.map((s) => [String(s._id), s.sessionDate])
  );

  return records
    .map((r) => ({
      sessionDate: dateBySession.get(String(r.sessionId)) ?? "",
      assistanceLevel: r.assistanceLevel as AssistanceLevel,
    }))
    .filter((e) => e.sessionDate !== "");
}

const PREVIEW_TEXT_LIMIT = 250;

function truncatePreview(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.length > PREVIEW_TEXT_LIMIT
    ? value.slice(0, PREVIEW_TEXT_LIMIT) + "…"
    : value;
}

export async function listTasks(filters: {
  workspaceId?: string;
  listId?: string;
  groupId?: string;
  statusId?: string;
  taskType?: "main" | "daily";
  includeArchived?: boolean;
  compact?: boolean;
  preview?: boolean;
}) {
  await connectDB();
  const query: Record<string, unknown> = filters.includeArchived
    ? {}
    : { isArchived: false };

  if (filters.workspaceId) {
    assertObjectId(filters.workspaceId, "workspaceId");
    query.workspaceId = filters.workspaceId;
  }
  if (filters.listId) {
    assertObjectId(filters.listId, "listId");
    query.listId = filters.listId;
  }
  if (filters.groupId) {
    assertObjectId(filters.groupId, "groupId");
    query.groupId = filters.groupId;
  }
  if (filters.statusId) {
    assertObjectId(filters.statusId, "statusId");
    query.statusId = filters.statusId;
  }
  if (filters.taskType) {
    query.taskType = filters.taskType;
  }

  if (filters.compact) {
    return Task.find(query)
      .select("_id workspaceId listId title position masteryLevel")
      .sort({ position: 1, createdAt: 1 })
      .lean();
  }

  const tasks = await Task.find(query)
    .sort({ position: 1, createdAt: 1 })
    .lean();

  if (tasks.length === 0) return [];

  const taskIds = tasks.map((t) => t._id);
  const dailyIds = tasks.filter((t) => t.taskType === "daily").map((t) => t._id);
  const [latestRecords, rules] = await Promise.all([
    LearningRecord.aggregate([
      { $match: { taskId: { $in: taskIds }, isArchived: false } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$taskId",
          results: { $first: "$results" },
          activities: { $first: "$activities" },
          createdAt: { $first: "$createdAt" },
        },
      },
    ]),
    dailyIds.length
      ? RecurrenceRule.find({ taskId: { $in: dailyIds } }).lean()
      : [],
  ]);
  const latestMap = new Map(
    latestRecords.map((r) => [
      String(r._id),
      r.results || r.activities || "",
    ])
  );

  const ruleMap = new Map(rules.map((r) => [String(r.taskId), r]));

  return tasks.map((task) => {
    const checklistProgress = computeChecklistProgress(task.checklistItems);
    const base = {
      ...task,
      checklistProgress,
      latestResult: latestMap.get(String(task._id)) ?? "",
      recurrence: ruleMap.get(String(task._id)) ?? null,
    };
    if (!filters.preview) return base;
    return {
      ...base,
      description: truncatePreview(task.description),
      knowledge: truncatePreview(task.knowledge),
      practice: truncatePreview(task.practice),
      notes: truncatePreview(task.notes),
      checklistItems: [],
    };
  });
}

export async function getTaskById(id: string) {
  assertObjectId(id, "task");
  await connectDB();

  const task = await Task.findById(id).lean();
  if (!task) throw new NotFoundError("Task not found");

  const [recurrence, relatedTasks, evidence] = await Promise.all([
    task.taskType === "daily"
      ? RecurrenceRule.findOne({ taskId: task._id }).lean()
      : Promise.resolve(null),
    task.relatedTaskIds.length > 0
      ? Task.find({ _id: { $in: task.relatedTaskIds } })
          .select("_id title taskType masteryLevel listId workspaceId isArchived")
          .lean()
      : Promise.resolve([]),
    getTaskMasteryEvidence(id),
  ]);

  return {
    ...task,
    checklistProgress: computeChecklistProgress(task.checklistItems),
    recurrence,
    relatedTasks,
    masteryEligibility: evaluateMasteryPromotion(3, evidence),
  };
}

export async function createTask(input: {
  workspaceId: string;
  listId: string;
  groupId?: string | null;
  statusId?: string | null;
  masteryLevel?: number;
  taskType: "main" | "daily";
  title: string;
  description?: string;
  knowledge?: string;
  practice?: string;
  notes?: string;
  nextReviewDate?: string | null;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  relatedTaskIds?: string[];
  checklistItems?: Array<{ title: string; isCompleted?: boolean }>;
  customValues?: Record<string, unknown>;
  recurrence?: {
    frequency: "daily" | "weekly" | "once";
    interval: number;
    daysOfWeek?: number[];
    startDate: string;
    endDate?: string | null;
    isActive?: boolean;
  };
}) {
  assertObjectId(input.workspaceId, "workspaceId");
  assertObjectId(input.listId, "listId");
  await connectDB();

  const list = await List.findById(input.listId).lean();
  if (!list || list.isArchived) {
    throw new NotFoundError("List not found or archived");
  }
  if (String(list.workspaceId) !== input.workspaceId) {
    throw new BadRequestError("List does not belong to the specified workspace");
  }

  if (input.groupId) {
    assertObjectId(input.groupId, "groupId");
    const group = await Group.findById(input.groupId).lean();
    if (!group || group.isArchived) {
      throw new NotFoundError("Group not found or archived");
    }
    if (String(group.listId) !== input.listId) {
      throw new BadRequestError("Group does not belong to the specified list");
    }
  }

  let resolvedStatusId = input.statusId ?? null;
  if (input.taskType === "main") {
    if (resolvedStatusId) {
      assertObjectId(resolvedStatusId, "statusId");
      const status = await Status.findById(resolvedStatusId).lean();
      if (!status || status.isArchived) {
        throw new NotFoundError("Status not found or archived");
      }
      if (String(status.workspaceId) !== input.workspaceId) {
        throw new BadRequestError(
          "Status does not belong to the specified workspace"
        );
      }
    } else {
      const defaultStatus =
        (await Status.findOne({
          workspaceId: input.workspaceId,
          isDefault: true,
          isArchived: false,
        }).lean()) ||
        (await Status.findOne({
          workspaceId: input.workspaceId,
          isArchived: false,
        })
          .sort({ position: 1 })
          .lean());
      if (!defaultStatus) {
        throw new BadRequestError("Workspace has no active status");
      }
      resolvedStatusId = String(defaultStatus._id);
    }
  }

  if (input.taskType === "daily" && !input.recurrence) {
    throw new BadRequestError(
      "Daily task requires a recurrence rule configuration"
    );
  }

  const relatedIds = await validateRelatedTasks(input.relatedTaskIds);

  const customFields = await CustomField.find({
    listId: input.listId,
    isArchived: false,
  }).lean();
  const customCheck = validateCustomValues(customFields, input.customValues, {
    enforceRequired: true,
  });
  if (!customCheck.valid) {
    throw new BadRequestError("Invalid custom field values", customCheck.errors);
  }

  const count = await Task.countDocuments({ listId: input.listId });
  const checklistDocs = (input.checklistItems ?? []).map((item, idx) => ({
    title: item.title,
    isCompleted: Boolean(item.isCompleted),
    position: idx,
    completedAt: item.isCompleted ? new Date() : null,
  }));

  return withTransaction(async (session) => {
    const [task] = await Task.create(
      [
        {
          workspaceId: input.workspaceId,
          listId: input.listId,
          groupId: input.groupId ?? null,
          statusId: resolvedStatusId,
          masteryLevel: input.masteryLevel ?? 0,
          taskType: input.taskType,
          title: input.title,
          description: input.description ?? "",
          knowledge: input.knowledge ?? "",
          practice: input.practice ?? "",
          notes: input.notes ?? "",
          nextReviewDate: input.nextReviewDate ?? null,
          dueDate: input.dueDate ?? null,
          startTime: input.startTime ?? null,
          endTime: input.endTime ?? null,
          position: count,
          relatedTaskIds: relatedIds,
          checklistItems: checklistDocs,
          customValues: customCheck.sanitized,
          isArchived: false,
        },
      ],
      { session }
    );

    let ruleObj = null;
    if (input.taskType === "daily" && input.recurrence) {
      const [rule] = await RecurrenceRule.create(
        [
          {
            taskId: task._id,
            frequency: input.recurrence.frequency,
            interval: input.recurrence.interval ?? 1,
            daysOfWeek: input.recurrence.daysOfWeek ?? [],
            startDate: input.recurrence.startDate,
            endDate: input.recurrence.endDate ?? null,
            isActive: input.recurrence.isActive ?? true,
          },
        ],
        { session }
      );
      ruleObj = rule.toObject();
    }

    const obj = task.toObject();
    return {
      ...obj,
      checklistProgress: computeChecklistProgress(obj.checklistItems),
      recurrence: ruleObj,
    };
  });
}

export async function updateTask(
  id: string,
  input: {
    groupId?: string | null;
    statusId?: string | null;
    masteryLevel?: number;
    confirmOverride?: boolean;
    masteryOverrideReason?: string;
    title?: string;
    description?: string;
    knowledge?: string;
    practice?: string;
    notes?: string;
    nextReviewDate?: string | null;
    dueDate?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    position?: number;
    relatedTaskIds?: string[];
    customValues?: Record<string, unknown>;
    recurrence?: Partial<{
      frequency: "daily" | "weekly" | "once";
      interval: number;
      daysOfWeek: number[];
      startDate: string;
      endDate: string | null;
      isActive: boolean;
    }>;
  }
) {
  assertObjectId(id, "task");
  await connectDB();

  const existing = await Task.findById(id).lean();
  if (!existing) throw new NotFoundError("Task not found");

  if (input.groupId) {
    assertObjectId(input.groupId, "groupId");
    const group = await Group.findById(input.groupId).lean();
    if (!group || group.isArchived) {
      throw new NotFoundError("Group not found or archived");
    }
    if (String(group.listId) !== String(existing.listId)) {
      throw new BadRequestError("Group does not belong to the task's list");
    }
  }

  if (input.statusId) {
    assertObjectId(input.statusId, "statusId");
    const status = await Status.findById(input.statusId).lean();
    if (!status || status.isArchived) {
      throw new NotFoundError("Status not found or archived");
    }
    if (String(status.workspaceId) !== String(existing.workspaceId)) {
      throw new BadRequestError(
        "Status does not belong to the task's workspace"
      );
    }
  }

  if (input.relatedTaskIds !== undefined) {
    await validateRelatedTasks(input.relatedTaskIds, id);
  }

  if (
    input.masteryLevel !== undefined &&
    input.masteryLevel >= 3 &&
    input.masteryLevel > existing.masteryLevel
  ) {
    const evidence = await getTaskMasteryEvidence(id);
    const check = evaluateMasteryPromotion(input.masteryLevel, evidence);
    if (!check.eligible) {
      if (!input.confirmOverride) {
        throw new UnprocessableError(
          check.warning ||
            "Chưa đủ 2 buổi thực hành độc lập khác ngày không dùng gợi ý",
          { masteryCheck: check }
        );
      }
      if (!input.masteryOverrideReason?.trim()) {
        throw new BadRequestError(
          "Vui lòng nhập lý do ghi đè khi nâng mức thành thạo chưa đủ 2 buổi độc lập"
        );
      }
    }
  }

  let mergedCustomValues: Record<string, unknown> | undefined;
  if (input.customValues !== undefined) {
    const customFields = await CustomField.find({
      listId: existing.listId,
      isArchived: false,
    }).lean();
    const combined = {
      ...(existing.customValues ?? {}),
      ...input.customValues,
    };
    const check = validateCustomValues(customFields, combined);
    if (!check.valid) {
      throw new BadRequestError("Invalid custom field values", check.errors);
    }
    mergedCustomValues = check.sanitized;
  }

  const updateFields: Record<string, unknown> = {};
  if (input.groupId !== undefined) updateFields.groupId = input.groupId;
  if (input.statusId !== undefined) updateFields.statusId = input.statusId;
  if (input.masteryLevel !== undefined)
    updateFields.masteryLevel = input.masteryLevel;
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.description !== undefined)
    updateFields.description = input.description;
  if (input.knowledge !== undefined) updateFields.knowledge = input.knowledge;
  if (input.practice !== undefined) updateFields.practice = input.practice;
  if (input.notes !== undefined) updateFields.notes = input.notes;
  if (input.nextReviewDate !== undefined)
    updateFields.nextReviewDate = input.nextReviewDate;
  if (input.dueDate !== undefined) updateFields.dueDate = input.dueDate;
  if (input.startTime !== undefined) updateFields.startTime = input.startTime;
  if (input.endTime !== undefined) updateFields.endTime = input.endTime;
  if (input.position !== undefined) updateFields.position = input.position;
  if (input.relatedTaskIds !== undefined)
    updateFields.relatedTaskIds = input.relatedTaskIds;
  if (mergedCustomValues !== undefined)
    updateFields.customValues = mergedCustomValues;

  return withTransaction(async (session) => {
    const updated = await Task.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { returnDocument: "after", session }
    ).lean();

    let recurrence = null;
    if (existing.taskType === "daily") {
      if (input.recurrence && Object.keys(input.recurrence).length > 0) {
        recurrence = await RecurrenceRule.findOneAndUpdate(
          { taskId: existing._id },
          { $set: input.recurrence },
          { returnDocument: "after", session }
        ).lean();
      } else {
        recurrence = await RecurrenceRule.findOne({ taskId: existing._id })
          .session(session)
          .lean();
      }
    }

    return {
      ...updated!,
      checklistProgress: computeChecklistProgress(updated!.checklistItems),
      recurrence,
    };
  });
}

export async function setTaskArchived(id: string, archived: boolean) {
  assertObjectId(id, "task");
  await connectDB();
  const updated = await Task.findByIdAndUpdate(
    id,
    {
      $set: {
        isArchived: archived,
        archivedAt: archived ? new Date() : null,
      },
    },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Task not found");
  return {
    ...updated,
    checklistProgress: computeChecklistProgress(updated.checklistItems),
  };
}

export async function mutateChecklist(
  taskId: string,
  payload:
    | { action: "add"; title: string; expectedUpdatedAt?: string }
    | {
        action: "toggle";
        itemId: string;
        isCompleted: boolean;
        expectedUpdatedAt?: string;
      }
    | {
        action: "rename";
        itemId: string;
        title: string;
        expectedUpdatedAt?: string;
      }
    | { action: "delete"; itemId: string; expectedUpdatedAt?: string }
    | {
        action: "reorder";
        orderedItemIds: string[];
        expectedUpdatedAt?: string;
      }
) {
  assertObjectId(taskId, "task");
  await connectDB();

  const existing = await Task.findById(taskId).lean();
  if (!existing) throw new NotFoundError("Task not found");

  if (payload.expectedUpdatedAt) {
    const expectedMs = new Date(payload.expectedUpdatedAt).getTime();
    const actualMs = new Date(existing.updatedAt).getTime();
    if (Number.isFinite(expectedMs) && expectedMs !== actualMs) {
      throw new ConflictError(
        "Task đã được cập nhật ở tab khác. Vui lòng tải lại dữ liệu mới nhất."
      );
    }
  }

  let updated = null;

  if (payload.action === "add") {
    const newItem = {
      _id: new mongoose.Types.ObjectId(),
      title: payload.title,
      isCompleted: false,
      position: existing.checklistItems.length,
      completedAt: null,
    };
    updated = await Task.findByIdAndUpdate(
      taskId,
      { $push: { checklistItems: newItem } },
      { returnDocument: "after" }
    ).lean();
  } else if (payload.action === "toggle") {
    updated = await Task.findOneAndUpdate(
      { _id: taskId, "checklistItems._id": payload.itemId },
      {
        $set: {
          "checklistItems.$[elem].isCompleted": payload.isCompleted,
          "checklistItems.$[elem].completedAt": payload.isCompleted
            ? new Date()
            : null,
        },
      },
      {
        arrayFilters: [
          { "elem._id": new mongoose.Types.ObjectId(payload.itemId) },
        ],
        returnDocument: "after",
      }
    ).lean();
    if (!updated) throw new NotFoundError("Checklist item not found");
  } else if (payload.action === "rename") {
    updated = await Task.findOneAndUpdate(
      { _id: taskId, "checklistItems._id": payload.itemId },
      { $set: { "checklistItems.$[elem].title": payload.title } },
      {
        arrayFilters: [
          { "elem._id": new mongoose.Types.ObjectId(payload.itemId) },
        ],
        returnDocument: "after",
      }
    ).lean();
    if (!updated) throw new NotFoundError("Checklist item not found");
  } else if (payload.action === "delete") {
    updated = await Task.findByIdAndUpdate(
      taskId,
      {
        $pull: {
          checklistItems: { _id: new mongoose.Types.ObjectId(payload.itemId) },
        },
      },
      { returnDocument: "after" }
    ).lean();
  } else if (payload.action === "reorder") {
    const itemMap = new Map(
      existing.checklistItems.map((i) => [String(i._id), i])
    );
    const reordered: typeof existing.checklistItems = [];
    for (const itemId of payload.orderedItemIds) {
      const found = itemMap.get(itemId);
      if (found) {
        reordered.push({ ...found, position: reordered.length });
        itemMap.delete(itemId);
      }
    }
    for (const leftover of itemMap.values()) {
      reordered.push({ ...leftover, position: reordered.length });
    }
    updated = await Task.findByIdAndUpdate(
      taskId,
      { $set: { checklistItems: reordered } },
      { returnDocument: "after" }
    ).lean();
  }

  if (!updated) throw new NotFoundError("Task not found");

  return {
    ...updated,
    checklistProgress: computeChecklistProgress(updated.checklistItems),
  };
}
