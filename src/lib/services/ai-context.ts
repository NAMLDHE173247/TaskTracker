import { connectDB } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  LearningRecord,
  LearningSession,
  List,
  MasteryLevel,
  Status,
  Task,
} from "@/lib/db/models";
import { computeChecklistProgress } from "@/lib/domain/progress";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

export async function getAiListContext(listId: string) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [
    allGroups,
    statuses,
    masteryLevels,
    customFields,
    allTasks,
  ] = await Promise.all([
    Group.find({ listId }).sort({ position: 1, createdAt: 1 }).lean(),
    Status.find({ workspaceId: list.workspaceId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
    MasteryLevel.find().sort({ level: 1 }).lean(),
    CustomField.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    // Include BOTH taskType: "main" and "daily" (R2), with FULL checklistItems (no preview truncation!)
    Task.find({ listId }).sort({ position: 1, createdAt: 1 }).lean(),
  ]);

  const groups = allGroups.filter((g) => !g.isArchived);
  const archivedGroups = allGroups
    .filter((g) => g.isArchived)
    .map((g) => ({
      _id: String(g._id),
      name: g.name,
      color: g.color,
      position: g.position,
    }));

  const tasks = allTasks
    .filter((t) => !t.isArchived)
    .map((t) => ({
      _id: String(t._id),
      workspaceId: String(t.workspaceId),
      listId: String(t.listId),
      groupId: t.groupId ? String(t.groupId) : null,
      statusId: t.statusId ? String(t.statusId) : null,
      masteryLevel: t.masteryLevel,
      taskType: t.taskType,
      title: t.title,
      description: t.description,
      knowledge: t.knowledge,
      practice: t.practice,
      notes: t.notes,
      nextReviewDate: t.nextReviewDate,
      dueDate: t.dueDate,
      startTime: t.startTime,
      endTime: t.endTime,
      position: t.position,
      relatedTaskIds: (t.relatedTaskIds ?? []).map((id) => String(id)),
      checklistItems: (t.checklistItems ?? []).map((ci) => ({
        _id: String(ci._id),
        title: ci.title,
        isCompleted: ci.isCompleted,
        position: ci.position,
        completedAt: ci.completedAt ? ci.completedAt.toISOString() : null,
      })),
      checklistProgress: computeChecklistProgress(t.checklistItems ?? []),
      customValues: (t.customValues ?? {}) as Record<string, unknown>,
      isArchived: false,
      updatedAt: t.updatedAt ? t.updatedAt.toISOString() : new Date().toISOString(),
    }));

  const archivedTasks = allTasks
    .filter((t) => t.isArchived)
    .map((t) => ({
      _id: String(t._id),
      title: t.title,
      groupId: t.groupId ? String(t.groupId) : null,
      taskType: t.taskType,
    }));

  // recentSessions (max 20) is strictly for UI dropdown picker — NOT used to filter prompt history (R5.7)
  const activeTaskObjectIds = allTasks
    .filter((t) => !t.isArchived)
    .map((t) => t._id);

  const sessionIdsFromRecords =
    activeTaskObjectIds.length > 0
      ? await LearningRecord.distinct("sessionId", {
          taskId: { $in: activeTaskObjectIds },
          isArchived: false,
        })
      : [];

  const recentSessionsRaw = await LearningSession.find({
    isArchived: false,
    $or: [
      { _id: { $in: sessionIdsFromRecords } },
      { workspaceId: list.workspaceId },
    ],
  })
    .sort({ sessionDate: -1, createdAt: -1 })
    .limit(20)
    .lean();

  const recordCountAgg =
    recentSessionsRaw.length > 0
      ? await LearningRecord.aggregate([
          {
            $match: {
              sessionId: { $in: recentSessionsRaw.map((s) => s._id) },
              isArchived: false,
            },
          },
          { $group: { _id: "$sessionId", count: { $sum: 1 } } },
        ])
      : [];
  const recCountMap = new Map(
    recordCountAgg.map((r) => [String(r._id), r.count as number])
  );

  const recentSessions = recentSessionsRaw.map((s) => ({
    _id: String(s._id),
    workspaceId: s.workspaceId ? String(s.workspaceId) : null,
    title: s.title,
    sessionDate: s.sessionDate,
    durationMinutes: s.durationMinutes ?? null,
    summary: s.summary,
    strengths: s.strengths,
    weaknesses: s.weaknesses,
    effortScore: s.effortScore ?? null,
    resultScore: s.resultScore ?? null,
    forgettingRisk: s.forgettingRisk,
    forgettingReason: s.forgettingReason,
    homework: s.homework,
    nextSessionPlan: s.nextSessionPlan,
    commitMessage: s.commitMessage,
    auditNotes: s.auditNotes,
    recordCount: recCountMap.get(String(s._id)) ?? 0,
    createdAt: s.createdAt ? s.createdAt.toISOString() : new Date().toISOString(),
  }));

  return {
    list: {
      _id: String(list._id),
      workspaceId: String(list.workspaceId),
      name: list.name,
      slug: list.slug,
      description: list.description,
      defaultView: list.defaultView,
      position: list.position,
      isArchived: list.isArchived,
    },
    groups: groups.map((g) => ({
      _id: String(g._id),
      workspaceId: String(g.workspaceId),
      listId: String(g.listId),
      name: g.name,
      description: g.description,
      color: g.color,
      position: g.position,
      isArchived: g.isArchived,
    })),
    archivedGroups,
    statuses: statuses.map((s) => ({
      _id: String(s._id),
      workspaceId: String(s.workspaceId),
      name: s.name,
      slug: s.slug,
      color: s.color,
      category: s.category,
      isDefault: s.isDefault,
      position: s.position,
    })),
    masteryLevels: masteryLevels.map((m) => ({
      _id: String(m._id),
      level: m.level,
      name: m.name,
      description: m.description,
      color: m.color,
    })),
    customFields: customFields.map((f) => ({
      _id: String(f._id),
      listId: String(f.listId),
      key: f.key,
      name: f.name,
      type: f.type,
      options: f.options ?? [],
      position: f.position,
      isRequired: f.isRequired,
    })),
    tasks,
    archivedTasks,
    recentSessions,
  };
}
