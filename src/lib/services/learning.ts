import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  LearningRecord,
  LearningSession,
  List,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import {
  evaluateMasteryPromotion,
  type AssistanceLevel,
} from "@/lib/domain/mastery";
import { isValidObjectId } from "@/lib/domain/validation";
import {
  BadRequestError,
  NotFoundError,
  UnprocessableError,
} from "@/lib/services/errors";
import { listGroups, listStatuses } from "@/lib/services/hierarchy";
import { listCustomFields } from "@/lib/services/views";
import { computeChecklistProgress } from "@/lib/domain/progress";
import { getTaskMasteryEvidence } from "@/lib/services/tasks";

function assertObjectId(id: string, label: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError(`Invalid ${label} ObjectId`);
  }
}

export async function listLearningSessions(options?: {
  workspaceId?: string;
  listId?: string;
  taskId?: string;
  forgettingRisk?: string;
  q?: string;
  includeArchived?: boolean;
}) {
  await connectDB();
  const filter: Record<string, unknown> = options?.includeArchived
    ? {}
    : { isArchived: false };
  if (options?.workspaceId) {
    assertObjectId(options.workspaceId, "workspaceId");
    filter.workspaceId = options.workspaceId;
  }
  if (
    options?.forgettingRisk &&
    ["low", "medium", "high"].includes(options.forgettingRisk)
  ) {
    filter.forgettingRisk = options.forgettingRisk;
  }

  let matchingTaskIds: string[] | null = null;
  if (options?.taskId) {
    assertObjectId(options.taskId, "taskId");
    matchingTaskIds = [options.taskId];
  } else if (options?.listId) {
    assertObjectId(options.listId, "listId");
    const tasks = await Task.find({ listId: options.listId })
      .select("_id")
      .lean();
    matchingTaskIds = tasks.map((t) => String(t._id));
  }

  if (matchingTaskIds !== null) {
    if (matchingTaskIds.length === 0) return [];
    const recs = await LearningRecord.find({
      taskId: { $in: matchingTaskIds },
      isArchived: false,
    })
      .select("sessionId")
      .lean();
    const sIds = Array.from(new Set(recs.map((r) => String(r.sessionId))));
    if (sIds.length === 0) return [];
    filter._id = { $in: sIds };
  }

  let sessions = await LearningSession.find(filter)
    .sort({ sessionDate: -1, createdAt: -1 })
    .lean();

  if (options?.q?.trim()) {
    const qLower = options.q.trim().toLowerCase();
    sessions = sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(qLower) ||
        s.summary.toLowerCase().includes(qLower) ||
        s.weaknesses.toLowerCase().includes(qLower) ||
        s.homework.toLowerCase().includes(qLower)
    );
  }

  if (sessions.length === 0) return [];

  const counts = await LearningRecord.aggregate([
    {
      $match: {
        sessionId: { $in: sessions.map((s) => s._id) },
        isArchived: false,
      },
    },
    { $group: { _id: "$sessionId", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count as number]));

  return sessions.map((s) => ({
    ...s,
    recordCount: countMap.get(String(s._id)) ?? 0,
  }));
}

export async function getLearningSessionById(id: string) {
  assertObjectId(id, "session");
  await connectDB();

  const session = await LearningSession.findById(id).lean();
  if (!session) throw new NotFoundError("Learning session not found");

  const records = await LearningRecord.find({
    sessionId: session._id,
    isArchived: false,
  })
    .sort({ createdAt: 1 })
    .lean();

  const taskIds = Array.from(new Set(records.map((r) => String(r.taskId))));
  const tasks =
    taskIds.length > 0
      ? await Task.find({ _id: { $in: taskIds } })
          .select("_id title listId workspaceId masteryLevel")
          .lean()
      : [];
  const taskMap = new Map(tasks.map((t) => [String(t._id), t]));

  return {
    ...session,
    records: records.map((r) => ({
      ...r,
      task: taskMap.get(String(r.taskId)) ?? null,
    })),
  };
}

export async function createLearningSession(input: {
  workspaceId?: string | null;
  title: string;
  sessionDate: string;
  startedAt?: string | null;
  endedAt?: string | null;
  durationMinutes?: number | null;
  summary?: string;
  strengths?: string;
  weaknesses?: string;
  effortScore?: number | null;
  resultScore?: number | null;
  forgettingRisk?: "low" | "medium" | "high";
  forgettingReason?: string;
  homework?: string;
  nextSessionPlan?: string;
  commitMessage?: string;
  auditNotes?: string;
}) {
  if (input.workspaceId) assertObjectId(input.workspaceId, "workspaceId");
  await connectDB();

  const session = await LearningSession.create({
    workspaceId: input.workspaceId ?? null,
    title: input.title,
    sessionDate: input.sessionDate,
    startedAt: input.startedAt ? new Date(input.startedAt) : null,
    endedAt: input.endedAt ? new Date(input.endedAt) : null,
    durationMinutes: input.durationMinutes ?? null,
    summary: input.summary ?? "",
    strengths: input.strengths ?? "",
    weaknesses: input.weaknesses ?? "",
    effortScore: input.effortScore ?? null,
    resultScore: input.resultScore ?? null,
    forgettingRisk: input.forgettingRisk ?? "medium",
    forgettingReason: input.forgettingReason ?? "",
    homework: input.homework ?? "",
    nextSessionPlan: input.nextSessionPlan ?? "",
    commitMessage: input.commitMessage ?? "",
    auditNotes: input.auditNotes ?? "",
    isArchived: false,
  });
  return session.toObject();
}

export async function updateLearningSession(
  id: string,
  input: Record<string, unknown>
) {
  assertObjectId(id, "session");
  await connectDB();
  const updated = await LearningSession.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Learning session not found");
  return updated;
}

export async function setLearningSessionArchived(
  id: string,
  archived: boolean
) {
  assertObjectId(id, "session");
  await connectDB();
  const updated = await LearningSession.findByIdAndUpdate(
    id,
    { $set: { isArchived: archived } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Learning session not found");
  return updated;
}

export async function createLearningRecordWithTaskSync(input: {
  sessionId: string;
  taskId: string;
  activities?: string;
  results?: string;
  mistakes?: string;
  reviewPoints?: string;
  assessment?: string;
  masteryBefore?: number;
  masteryAfter: number;
  masteryEvidence?: string;
  confirmOverride?: boolean;
  masteryOverrideReason?: string;
  assistanceLevel: AssistanceLevel;
  nextReviewDate?: string | null;
  updateTaskStatusId?: string | null;
  exercises?: Array<{
    title: string;
    description?: string;
    code?: string;
    codeUrl?: string;
    result?: string;
    score?: number | null;
    executionVerified?: boolean;
  }>;
  questions?: Array<{
    question: string;
    userAnswer?: string;
    expectedAnswer?: string;
    result?: string;
    feedback?: string;
  }>;
}) {
  assertObjectId(input.sessionId, "sessionId");
  assertObjectId(input.taskId, "taskId");
  if (input.updateTaskStatusId) {
    assertObjectId(input.updateTaskStatusId, "updateTaskStatusId");
  }
  await connectDB();

  const [sessionDoc, taskDoc] = await Promise.all([
    LearningSession.findOne({
      _id: input.sessionId,
      isArchived: false,
    }).lean(),
    Task.findById(input.taskId).lean(),
  ]);
  if (!sessionDoc) throw new NotFoundError("Learning session not found");
  if (!taskDoc) throw new NotFoundError("Task not found");

  if (input.updateTaskStatusId) {
    const status = await Status.findById(input.updateTaskStatusId).lean();
    if (
      !status ||
      status.isArchived ||
      String(status.workspaceId) !== String(taskDoc.workspaceId)
    ) {
      throw new BadRequestError(
        "Status không hợp lệ hoặc không thuộc cùng Workspace"
      );
    }
  }

  const masteryBefore = input.masteryBefore ?? taskDoc.masteryLevel;
  const existingEvidence = await getTaskMasteryEvidence(input.taskId);
  const promoCheck = evaluateMasteryPromotion(
    input.masteryAfter,
    existingEvidence,
    {
      sessionDate: sessionDoc.sessionDate,
      assistanceLevel: input.assistanceLevel,
    }
  );

  if (
    input.masteryAfter >= 3 &&
    input.masteryAfter > masteryBefore &&
    !promoCheck.eligible
  ) {
    if (!input.confirmOverride) {
      throw new UnprocessableError(
        promoCheck.warning ||
          "Chưa đủ 2 buổi thực hành độc lập khác ngày không dùng gợi ý",
        { masteryCheck: promoCheck }
      );
    }
    if (!input.masteryOverrideReason?.trim()) {
      throw new BadRequestError(
        "Cần nhập lý do ghi đè khi nâng mức thành thạo chưa đủ 2 buổi độc lập"
      );
    }
  }

  return withTransaction(async (dbSession) => {
    const [record] = await LearningRecord.create(
      [
        {
          sessionId: sessionDoc._id,
          taskId: taskDoc._id,
          activities: input.activities ?? "",
          results: input.results ?? "",
          mistakes: input.mistakes ?? "",
          reviewPoints: input.reviewPoints ?? "",
          assessment: input.assessment ?? "",
          masteryBefore,
          masteryAfter: input.masteryAfter,
          masteryEvidence: input.masteryEvidence ?? "",
          masteryOverrideReason: input.masteryOverrideReason ?? "",
          assistanceLevel: input.assistanceLevel,
          nextReviewDate: input.nextReviewDate ?? null,
          exercises: input.exercises ?? [],
          questions: input.questions ?? [],
          isArchived: false,
        },
      ],
      { session: dbSession }
    );

    const taskUpdates: Record<string, unknown> = {
      masteryLevel: input.masteryAfter,
    };
    if (input.nextReviewDate !== undefined) {
      taskUpdates.nextReviewDate = input.nextReviewDate;
    }
    if (input.updateTaskStatusId) {
      taskUpdates.statusId = input.updateTaskStatusId;
    }

    const updatedTask = await Task.findByIdAndUpdate(
      taskDoc._id,
      { $set: taskUpdates },
      { returnDocument: "after", session: dbSession }
    ).lean();

    return {
      record: record.toObject(),
      task: updatedTask,
      masteryCheck: promoCheck,
    };
  });
}

export async function updateLearningRecord(
  id: string,
  input: Record<string, unknown>
) {
  assertObjectId(id, "learningRecord");
  await connectDB();
  const updated = await LearningRecord.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Learning record not found");
  return updated;
}

export async function setLearningRecordArchived(
  id: string,
  archived: boolean
) {
  assertObjectId(id, "learningRecord");
  await connectDB();
  const updated = await LearningRecord.findByIdAndUpdate(
    id,
    { $set: { isArchived: archived } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Learning record not found");
  return updated;
}

async function loadTaskHistory(taskId: string) {
  assertObjectId(taskId, "task");
  await connectDB();
  const [task, records] = await Promise.all([
    Task.findById(taskId).lean(),
    LearningRecord.find({ taskId, isArchived: false }).sort({ createdAt: -1 }).lean(),
  ]);
  if (!task) throw new NotFoundError("Task not found");

  return { task, records };
}

async function withSessions({ task, records }: Awaited<ReturnType<typeof loadTaskHistory>>) {
  const sessionIds = Array.from(
    new Set(records.map((r) => String(r.sessionId)))
  );
  const sessions =
    sessionIds.length > 0
      ? await LearningSession.find({ _id: { $in: sessionIds } })
          .select("_id title sessionDate effortScore resultScore forgettingRisk isArchived")
          .lean()
      : [];
  const sessionMap = new Map(sessions.map((s) => [String(s._id), s]));

  const history = records
    .map((r) => ({
      ...r,
      session: sessionMap.get(String(r.sessionId)) ?? null,
    }))
    .sort((a, b) => {
      const dateA = a.session?.sessionDate ?? "";
      const dateB = b.session?.sessionDate ?? "";
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });

  const evidence = history.flatMap(({ session, assistanceLevel }) =>
    session?.isArchived === false ? [{ sessionDate: session.sessionDate, assistanceLevel }] : []
  );
  return {
    taskId: String(task._id),
    masteryLevel: task.masteryLevel,
    masteryEligibility: evaluateMasteryPromotion(3, evidence),
    records: history,
  };
}

export async function getTaskLearningHistory(taskId: string) {
  return withSessions(await loadTaskHistory(taskId));
}

export async function getTaskDetailBundle(taskId: string) {
  const data = await loadTaskHistory(taskId);
  const { task } = data;
  const [history, groups, statuses, customFields] = await Promise.all([
    withSessions(data),
    listGroups(String(task.listId)),
    listStatuses(String(task.workspaceId)),
    listCustomFields(String(task.listId)),
  ]);
  return {
    task: { ...task, checklistProgress: computeChecklistProgress(task.checklistItems) },
    history,
    groups,
    statuses,
    customFields,
  };
}

export async function listLearningRecordsFeed(options?: {
  workspaceId?: string;
  listId?: string;
  taskId?: string;
  forgettingRisk?: string;
  q?: string;
}) {
  await connectDB();

  const taskFilter: Record<string, unknown> = {};
  if (options?.workspaceId) {
    assertObjectId(options.workspaceId, "workspaceId");
    taskFilter.workspaceId = options.workspaceId;
  }
  if (options?.listId) {
    assertObjectId(options.listId, "listId");
    taskFilter.listId = options.listId;
  }
  if (options?.taskId) {
    assertObjectId(options.taskId, "taskId");
    taskFilter._id = options.taskId;
  }

  const matchingTasks = await Task.find(taskFilter)
    .select("_id title listId workspaceId masteryLevel")
    .lean();
  if (matchingTasks.length === 0) return [];

  const taskMap = new Map(matchingTasks.map((t) => [String(t._id), t]));
  const records = await LearningRecord.find({
    taskId: { $in: matchingTasks.map((t) => t._id) },
    isArchived: false,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (records.length === 0) return [];

  const sessionIds = Array.from(
    new Set(records.map((r) => String(r.sessionId)))
  );
  const listIds = Array.from(
    new Set(matchingTasks.map((t) => String(t.listId)))
  );
  const wsIds = Array.from(
    new Set(matchingTasks.map((t) => String(t.workspaceId)))
  );

  const [sessions, lists, workspaces] = await Promise.all([
    LearningSession.find({ _id: { $in: sessionIds }, isArchived: false })
      .select("_id title sessionDate effortScore resultScore forgettingRisk")
      .lean(),
    List.find({ _id: { $in: listIds } }).select("_id name").lean(),
    Workspace.find({ _id: { $in: wsIds } }).select("_id name color").lean(),
  ]);

  const sessionMap = new Map(sessions.map((s) => [String(s._id), s]));
  const listMap = new Map(lists.map((l) => [String(l._id), l]));
  const wsMap = new Map(workspaces.map((w) => [String(w._id), w]));

  let enriched = records
    .map((r) => {
      const task = taskMap.get(String(r.taskId)) ?? null;
      const session = sessionMap.get(String(r.sessionId)) ?? null;
      if (!session || !task) return null;
      const workspace = wsMap.get(String(task.workspaceId)) ?? null;
      const list = listMap.get(String(task.listId)) ?? null;
      return {
        ...r,
        session,
        task,
        workspace,
        list,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (
    options?.forgettingRisk &&
    ["low", "medium", "high"].includes(options.forgettingRisk)
  ) {
    enriched = enriched.filter(
      (r) => r.session.forgettingRisk === options.forgettingRisk
    );
  }

  if (options?.q?.trim()) {
    const qLower = options.q.trim().toLowerCase();
    enriched = enriched.filter(
      (r) =>
        r.task.title.toLowerCase().includes(qLower) ||
        r.session.title.toLowerCase().includes(qLower) ||
        r.activities.toLowerCase().includes(qLower) ||
        r.results.toLowerCase().includes(qLower) ||
        r.mistakes.toLowerCase().includes(qLower) ||
        r.reviewPoints.toLowerCase().includes(qLower) ||
        r.assessment.toLowerCase().includes(qLower)
    );
  }

  return enriched.sort((a, b) => {
    const da = a.session.sessionDate || "";
    const db = b.session.sessionDate || "";
    if (da !== db) return db.localeCompare(da);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
