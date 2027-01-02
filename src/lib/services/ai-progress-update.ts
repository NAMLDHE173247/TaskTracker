import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  LearningRecord,
  LearningSession,
  List,
  MasteryLevel,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import { validateCustomValues } from "@/lib/domain/custom-fields";
import { getTodayDateString } from "@/lib/domain/dates";
import {
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
  PROGRESS_UPDATE_GUIDE,
  renderPromptVariables,
} from "@/lib/domain/default-prompts";
import {
  computeTaskLearningStats,
  selectFocusTasks,
} from "@/lib/domain/learning-stats";
import {
  evaluateMasteryPromotion,
  type AssistanceLevel,
} from "@/lib/domain/mastery";
import { isValidObjectId } from "@/lib/domain/validation";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableError,
} from "@/lib/services/errors";
import { getTaskMasteryEvidence } from "@/lib/services/tasks";
import {
  buildByNormMap,
  extractJsonFromAiResponse,
  filterProgressCustomValuesPatch,
  formatChecklistForPrompt,
  formatCustomFieldsForPrompt,
  formatCustomValuesForPrompt,
  mergeByIdOrKey,
  normalizeText,
  optionalDateString,
  optionalEnum,
  optionalFloat,
  optionalInt,
  optionalIsoDateTime,
  optionalNonEmptyString,
  resolveChecklistItemByRef,
  resolveTaskByRef,
  safeOptionalBoolean,
  type AiPromptManifest,
  type AiPromptManifestGroup,
  type AiPromptManifestSession,
} from "@/lib/services/ai-shared";

// ============================================================================
// Strict Zod schemas for Progress flow (R1, R3, R5)
// NO confirmOverride, masteryOverrideReason, allowDuplicateSession, or .default()!
// ============================================================================

const progressChecklistUpdateSchema = z
  .object({
    id: optionalNonEmptyString(64),
    title: optionalNonEmptyString(300),
    isCompleted: safeOptionalBoolean,
  })
  .strict()
  .refine(
    (c) => Boolean(c.id || c.title),
    "Mỗi mục checklistUpdates phải có id hoặc title"
  );

const progressChecklistAddSchema = z.union([
  z.string().trim().min(1).max(300),
  z
    .object({
      title: z.string().trim().min(1).max(300),
    })
    .strict(),
]);

const progressExerciseSchema = z
  .object({
    id: optionalNonEmptyString(64),
    title: z.string().trim().min(1).max(200),
    description: optionalNonEmptyString(4000),
    code: optionalNonEmptyString(20000),
    codeUrl: optionalNonEmptyString(500),
    result: optionalNonEmptyString(2000),
    score: optionalFloat(0, 100),
    executionVerified: safeOptionalBoolean,
  })
  .strict();

const progressQuestionSchema = z
  .object({
    id: optionalNonEmptyString(64),
    question: z.string().trim().min(1).max(2000),
    userAnswer: optionalNonEmptyString(4000),
    expectedAnswer: optionalNonEmptyString(4000),
    result: optionalEnum(["Đúng", "Đúng một phần", "Sai"] as const),
    feedback: optionalNonEmptyString(4000),
  })
  .strict();

const progressSessionSchema = z
  .object({
    sessionId: optionalNonEmptyString(64),
    title: z.string().trim().min(1).max(200),
    sessionDate: z.string().trim().refine(
      (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(`${d}T00:00:00Z`).getTime()),
      "sessionDate must be YYYY-MM-DD"
    ),
    startedAt: optionalIsoDateTime,
    endedAt: optionalIsoDateTime,
    durationMinutes: optionalInt(0, 1440),
    summary: optionalNonEmptyString(8000),
    strengths: optionalNonEmptyString(4000),
    weaknesses: optionalNonEmptyString(4000),
    effortScore: optionalFloat(0, 10),
    resultScore: optionalFloat(0, 10),
    forgettingRisk: optionalEnum(["low", "medium", "high"] as const),
    forgettingReason: optionalNonEmptyString(2000),
    homework: optionalNonEmptyString(4000),
    nextSessionPlan: optionalNonEmptyString(4000),
    commitMessage: optionalNonEmptyString(1000),
    auditNotes: optionalNonEmptyString(4000),
  })
  .strict();

const progressTaskUpdateSchema = z
  .object({
    taskId: optionalNonEmptyString(64),
    taskTitle: z.string().trim().min(1).max(300),
    masteryAfter: optionalInt(0, 4),
    statusName: optionalNonEmptyString(100),
    nextReviewDate: optionalDateString,
    notes: optionalNonEmptyString(8000),
    customValues: z.record(z.string(), z.unknown()).optional(),
    checklistUpdates: z.array(progressChecklistUpdateSchema).optional(),
    addChecklistItems: z.array(progressChecklistAddSchema).optional(),
    newChecklistItems: z.array(progressChecklistAddSchema).optional(),
    activities: optionalNonEmptyString(8000),
    results: optionalNonEmptyString(8000),
    mistakes: optionalNonEmptyString(8000),
    reviewPoints: optionalNonEmptyString(4000),
    assessment: optionalNonEmptyString(4000),
    assistanceLevel: optionalEnum([
      "none",
      "hint",
      "guided",
      "solution",
      "unknown",
    ] as const),
    masteryEvidence: optionalNonEmptyString(2000),
    exercises: z.array(progressExerciseSchema).optional(),
    questions: z.array(progressQuestionSchema).optional(),
  })
  .strict();

export const progressPayloadSchema = z
  .object({
    kind: z.literal("progress"),
    session: progressSessionSchema.optional(),
    updates: z
      .array(progressTaskUpdateSchema)
      .min(1, "Cần ít nhất 1 mục trong updates"),
  })
  .strict();

export type ProgressPayload = z.infer<typeof progressPayloadSchema>;
export type ProgressTaskUpdate = z.infer<typeof progressTaskUpdateSchema>;

export const progressApplyBodySchema = z
  .object({
    payload: progressPayloadSchema,
    overrides: z
      .record(
        z.string(),
        z
          .object({
            confirm: z.literal(true),
            reason: z.string().trim().min(1, "Cần nhập lý do ghi đè"),
          })
          .strict()
      )
      .optional(),
    allowDuplicateSession: z.boolean().optional(),
  })
  .strict();

function formatZodIssues(error: z.ZodError): string {
  const details = error.issues.map((iss) => {
    const path = iss.path.join(".") || "(root)";
    if (iss.code === "unrecognized_keys") {
      return `Trường không được phép trong luồng Tiến độ: ${iss.keys.join(", ")}`;
    }
    if (path === "kind") {
      return `JSON phải có "kind": "progress" (bạn có thể đã dán nhầm JSON Thành phần)`;
    }
    return `${path}: ${iss.message}`;
  });
  return details.join("; ");
}

export function parseProgressPayload(rawText: string): ProgressPayload {
  const parsedJson = extractJsonFromAiResponse(rawText);
  const parsed = progressPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new BadRequestError(
      `JSON Tiến độ không hợp lệ: ${formatZodIssues(parsed.error)}`,
      parsed.error.issues
    );
  }
  return parsed.data;
}

// ============================================================================
// Checklist operations — Progress ONLY (R1 + R5.4: ADD first, THEN updates!)
// ============================================================================

export interface ChecklistLike {
  _id: mongoose.Types.ObjectId;
  title: string;
  isCompleted: boolean;
  position: number;
  completedAt: Date | null;
}

export interface ProgressChecklistResult {
  nextItems: ChecklistLike[];
  added: string[];
  skippedDuplicates: string[];
  updated: Array<{ id: string; title: string; isCompleted: boolean }>;
  unmatched: Array<{ id?: string; title?: string; reason: string }>;
  ambiguous: Array<{ id?: string; title?: string; reason: string }>;
}

export function applyProgressChecklistOps(
  existing: ChecklistLike[],
  ops: {
    checklistUpdates?: Array<{ id?: string; title?: string; isCompleted?: boolean }>;
    addChecklistItems?: Array<string | { title: string }>;
    newChecklistItems?: Array<string | { title: string }>;
  }
): ProgressChecklistResult {
  const nextItems: ChecklistLike[] = existing.map((ci) => ({
    _id: ci._id,
    title: ci.title,
    isCompleted: ci.isCompleted,
    position: ci.position,
    completedAt: ci.completedAt,
  }));

  const seenNorm = new Set(nextItems.map((ci) => normalizeText(ci.title)));
  const added: string[] = [];
  const skippedDuplicates: string[] = [];

  // STEP 1 (R5.4): ADD first (deduped against existing DB items + current batch)
  const combinedAdds = [
    ...(ops.addChecklistItems ?? []),
    ...(ops.newChecklistItems ?? []),
  ];
  for (const entry of combinedAdds) {
    const title = (typeof entry === "string" ? entry : entry.title).trim();
    if (!title) continue;
    const norm = normalizeText(title);
    if (seenNorm.has(norm)) {
      skippedDuplicates.push(title);
      continue;
    }
    seenNorm.add(norm);
    nextItems.push({
      _id: new mongoose.Types.ObjectId(),
      title,
      isCompleted: false,
      position: nextItems.length,
      completedAt: null,
    });
    added.push(title);
  }

  // STEP 2 (R5.4): Apply checklistUpdates on top of the list AFTER additions
  const updated: Array<{ id: string; title: string; isCompleted: boolean }> = [];
  const unmatched: Array<{ id?: string; title?: string; reason: string }> = [];
  const ambiguous: Array<{ id?: string; title?: string; reason: string }> = [];

  for (const upd of ops.checklistUpdates ?? []) {
    const res = resolveChecklistItemByRef(nextItems, {
      id: upd.id,
      title: upd.title,
    });
    if (!res.matched) {
      if (res.ambiguous) {
        ambiguous.push({ id: upd.id, title: upd.title, reason: res.reason });
      } else {
        unmatched.push({ id: upd.id, title: upd.title, reason: res.reason });
      }
      continue;
    }
    // R5.8: isCompleted === undefined (from undefined/null/"") preserves existing state!
    if (upd.isCompleted !== undefined) {
      res.item.isCompleted = upd.isCompleted;
      res.item.completedAt = upd.isCompleted ? new Date() : null;
      updated.push({
        id: String(res.item._id),
        title: res.item.title,
        isCompleted: upd.isCompleted,
      });
    }
  }

  return {
    nextItems: nextItems.map((ci, idx) => ({ ...ci, position: idx })),
    added,
    skippedDuplicates,
    updated,
    unmatched,
    ambiguous,
  };
}

// ============================================================================
// Duplicate session detection (no DB migration required)
// ============================================================================

export interface DuplicateSessionWarning {
  existingSessionId: string;
  existingTitle: string;
  existingDate: string;
  reason: string;
}

async function detectDuplicateSession(
  workspaceId: mongoose.Types.ObjectId,
  session: { sessionId?: string; title: string; sessionDate: string },
  resolvedTaskIds: string[]
): Promise<DuplicateSessionWarning | null> {
  if (session.sessionId) return null;

  const candidates = await LearningSession.find({
    workspaceId,
    sessionDate: session.sessionDate,
    isArchived: false,
  })
    .sort({ createdAt: -1 })
    .lean();

  const targetNormTitle = normalizeText(session.title);
  const matchingSessions = candidates.filter(
    (c) => normalizeText(c.title) === targetNormTitle
  );
  if (matchingSessions.length === 0) return null;

  if (resolvedTaskIds.length === 0) {
    const first = matchingSessions[0];
    return {
      existingSessionId: String(first._id),
      existingTitle: first.title,
      existingDate: first.sessionDate,
      reason: `Đã có buổi học "${first.title}" ngày ${first.sessionDate}`,
    };
  }

  const candRecords = await LearningRecord.find({
    sessionId: { $in: matchingSessions.map((c) => c._id) },
    isArchived: false,
  })
    .select("sessionId taskId")
    .lean();

  const taskSetBySession = new Map<string, Set<string>>();
  for (const r of candRecords) {
    const sid = String(r.sessionId);
    const s = taskSetBySession.get(sid) ?? new Set<string>();
    s.add(String(r.taskId));
    taskSetBySession.set(sid, s);
  }

  for (const c of matchingSessions) {
    const existingTasks = taskSetBySession.get(String(c._id));
    if (!existingTasks || existingTasks.size === 0) {
      return {
        existingSessionId: String(c._id),
        existingTitle: c.title,
        existingDate: c.sessionDate,
        reason: `Đã có buổi học trùng tên & ngày "${c.title}" (${c.sessionDate})`,
      };
    }
    const overlap = resolvedTaskIds.some((id) => existingTasks.has(id));
    if (overlap) {
      return {
        existingSessionId: String(c._id),
        existingTitle: c.title,
        existingDate: c.sessionDate,
        reason: `Đã có buổi học "${c.title}" (${c.sessionDate}) chứa cùng học phần`,
      };
    }
  }

  return null;
}

// ============================================================================
// Prompt Generation (R2 full info + manifest + R3 Copy cập nhật tiến độ + R5.7/R5.10)
// ============================================================================

export interface AiProgressPromptOptions {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  checklistItemIds?: string[];
  sessionIds?: string[];
  targetSessionId?: string;
  includeCompletedChecklist?: boolean;
  includeGroups?: boolean;
  includeChecklists?: boolean;
  includeSessions?: boolean;
  scopeLabel?: string;
  minutes?: number;
  studyMode?: string;
  topicGroupId?: string;
  topicTaskId?: string;
  topicLabel?: string;
}

function buildRealProgressJsonTemplate(params: {
  today: string;
  minutes: number;
  targetSessionId?: string;
  statuses: Array<{ name: string }>;
  customFields: Array<{ key: string; name: string; type: string }>;
  tasks: Array<{
    _id: mongoose.Types.ObjectId;
    title: string;
    checklistItems: Array<{ _id: mongoose.Types.ObjectId; title: string; isCompleted: boolean }>;
  }>;
}): string {
  const statusHint =
    params.statuses.length > 0
      ? params.statuses.map((s) => s.name).join(" | ")
      : "Chưa học | Đang học | Ôn tập | Hoàn thành";

  const customValuesSample: Record<string, string> = {};
  for (const cf of params.customFields) {
    customValuesSample[cf.key] = `<${cf.name} (${cf.type})>`;
  }

  const sessionObj: Record<string, unknown> = {
    ...(params.targetSessionId ? { sessionId: params.targetSessionId } : {}),
    title: "<tên buổi học>",
    sessionDate: params.today,
    startedAt: "<ISO datetime, bỏ nếu không rõ>",
    endedAt: "<ISO datetime, bỏ nếu không rõ>",
    durationMinutes: params.minutes,
    summary: "<tóm tắt buổi học>",
    strengths: "<điểm mạnh có bằng chứng>",
    weaknesses: "<điểm yếu có bằng chứng>",
    effortScore: "<số 0-10>",
    resultScore: "<số 0-10>",
    forgettingRisk: "<low | medium | high>",
    forgettingReason: "<lý do đánh giá>",
    homework: "<bài tập về nhà 15 phút>",
    nextSessionPlan: "<kế hoạch buổi sau>",
    commitMessage: "<Git commit message tiếng Anh>",
    auditNotes: "<ghi chú tự soi chấm điểm>",
  };

  const updatesSample =
    params.tasks.length > 0
      ? params.tasks.map((t) => ({
          taskId: String(t._id),
          taskTitle: t.title,
          masteryAfter: "<số 0-4>",
          statusName: `<${statusHint}>`,
          nextReviewDate: "<YYYY-MM-DD>",
          notes: "<ghi chú nếu cập nhật>",
          ...(Object.keys(customValuesSample).length > 0
            ? { customValues: customValuesSample }
            : {}),
          checklistUpdates: t.checklistItems.map((ci) => ({
            id: String(ci._id),
            title: ci.title,
            isCompleted: `<true | false (hiện tại: ${ci.isCompleted})>`,
          })),
          addChecklistItems: ["<bỏ nếu không thêm>"],
          activities: "<đã làm gì>",
          results: "<kết quả đạt được>",
          mistakes: "<lỗi mắc phải>",
          reviewPoints: "<điểm cần ôn>",
          assessment: "<lý do giữ/nâng mức>",
          assistanceLevel: "<none | hint | guided | solution | unknown>",
          masteryEvidence: "<bằng chứng cụ thể>",
          exercises: [
            {
              id: "<bỏ nếu bài mới>",
              title: "<tên bài>",
              description: "<đề bài>",
              code: "<code nộp>",
              codeUrl: "<link nếu có>",
              result: "<Pass/Fail + nhận xét>",
              score: "<số 0-100>",
              executionVerified: "<true | false>",
            },
          ],
          questions: [
            {
              id: "<bỏ nếu câu mới>",
              question: "<câu hỏi>",
              userAnswer: "<trả lời>",
              expectedAnswer: "<đáp án chuẩn>",
              result: "<Đúng | Đúng một phần | Sai>",
              feedback: "<nhận xét>",
            },
          ],
        }))
      : [
          {
            taskId: "<taskId>",
            taskTitle: "<tên học phần>",
          },
        ];

  return JSON.stringify(
    {
      kind: "progress",
      session: sessionObj,
      updates: updatesSample,
    },
    null,
    2
  );
}

export async function generateAiProgressPrompt(
  listId: string,
  taskIdOrOptions?: string | AiProgressPromptOptions
) {
  const options: AiProgressPromptOptions =
    typeof taskIdOrOptions === "string"
      ? { taskId: taskIdOrOptions }
      : taskIdOrOptions ?? {};

  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  for (const id of [
    options.taskId,
    options.targetSessionId,
    ...(options.taskIds ?? []),
    ...(options.groupIds ?? []),
    ...(options.checklistItemIds ?? []),
    ...(options.sessionIds ?? []),
  ]) {
    if (id && !isValidObjectId(id)) {
      throw new BadRequestError(`Invalid ObjectId: ${id}`);
    }
  }

  await connectDB();
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [workspace, statuses, masteryLevels, customFields, groups, allListTasks] =
    await Promise.all([
      Workspace.findById(list.workspaceId).lean(),
      Status.find({ workspaceId: list.workspaceId, isArchived: false })
        .sort({ position: 1 })
        .lean(),
      MasteryLevel.find().sort({ level: 1 }).lean(),
      CustomField.find({ listId, isArchived: false })
        .sort({ position: 1 })
        .lean(),
      Group.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
      // Include BOTH taskType: "main" and "daily" (R2)!
      Task.find({ listId }).sort({ position: 1, createdAt: 1 }).lean(),
    ]);

  const activeAllTasks = allListTasks.filter((t) => !t.isArchived);
  const archivedTasks = allListTasks.filter((t) => t.isArchived);

  const taskIdFilterSet =
    options.taskId
      ? new Set([options.taskId])
      : options.taskIds && options.taskIds.length > 0
        ? new Set(options.taskIds)
        : null;
  const groupIdFilterSet =
    !options.taskId && options.groupIds && options.groupIds.length > 0
      ? new Set(options.groupIds)
      : null;

  const scopeTasks = activeAllTasks.filter((t) => {
    if (taskIdFilterSet && !taskIdFilterSet.has(String(t._id))) return false;
    if (groupIdFilterSet && (!t.groupId || !groupIdFilterSet.has(String(t.groupId)))) {
      return false;
    }
    return true;
  });

  const statusNameById = new Map(statuses.map((s) => [String(s._id), s.name]));
  const groupNameById = new Map(groups.map((g) => [String(g._id), g.name]));
  const allTaskTitleById = new Map(allListTasks.map((t) => [String(t._id), t.title]));
  const today = getTodayDateString();
  const minutes =
    typeof options.minutes === "number" && options.minutes > 0
      ? options.minutes
      : 60;
  const studyMode = options.studyMode?.trim() || "Ôn tập";
  const includeCompletedChecklist = options.includeCompletedChecklist !== false;
  const includeGroups = options.includeGroups !== false;
  const includeChecklists = options.includeChecklists !== false;
  const includeSessions = options.includeSessions !== false;
  const focusChecklistIdSet = new Set(options.checklistItemIds ?? []);

  // R5.7: Query LearningRecord DIRECTLY per taskId in scope (NOT from global 20 recentSessions!)
  const scopeTaskObjectIds = scopeTasks.map((t) => t._id);
  const rawRecords =
    scopeTaskObjectIds.length > 0
      ? await LearningRecord.find({
          taskId: { $in: scopeTaskObjectIds },
          isArchived: false,
        })
          .sort({ createdAt: -1 })
          .lean()
      : [];

  const recordSessionIds = Array.from(
    new Set(rawRecords.map((r) => String(r.sessionId)))
  );
  const explicitSessionIds = new Set(options.sessionIds ?? []);
  const allNeededSessionIds = Array.from(
    new Set([...recordSessionIds, ...Array.from(explicitSessionIds)])
  );

  const sessionsRaw =
    allNeededSessionIds.length > 0
      ? await LearningSession.find({
          _id: { $in: allNeededSessionIds },
          isArchived: false,
        })
          .sort({ sessionDate: -1, createdAt: -1 })
          .lean()
      : [];

  const sessionById = new Map(sessionsRaw.map((s) => [String(s._id), s]));
  const recordsByTaskId = new Map<string, typeof rawRecords>();
  for (const r of rawRecords) {
    if (!sessionById.has(String(r.sessionId))) continue;
    const tid = String(r.taskId);
    const listArr = recordsByTaskId.get(tid) ?? [];
    listArr.push(r);
    recordsByTaskId.set(tid, listArr);
  }

  // Sort each task's records by sessionDate desc, then createdAt desc
  for (const [, arr] of recordsByTaskId) {
    arr.sort((a, b) => {
      const sa = sessionById.get(String(a.sessionId));
      const sb = sessionById.get(String(b.sessionId));
      const da = sa?.sessionDate ?? "";
      const db = sb?.sessionDate ?? "";
      if (da !== db) return db.localeCompare(da);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  const statsByTaskId = new Map(
    scopeTasks.map((t) => {
      const tid = String(t._id);
      const recs = (recordsByTaskId.get(tid) ?? []).map((r) => ({
        sessionDate: sessionById.get(String(r.sessionId))?.sessionDate || "",
        assistanceLevel: r.assistanceLevel,
        exercises: r.exercises,
        questions: r.questions,
        createdAt: r.createdAt,
      }));
      return [tid, computeTaskLearningStats(recs, today)];
    })
  );

  // Pick up to 5 focus tasks (ONLY for ★ TRỌNG TÂM badge — ALL scope tasks still output FULL info & checklists!)
  const focusCandidates = scopeTasks.map((t) => {
    const tid = String(t._id);
    const stats = statsByTaskId.get(tid) ?? {
      independentDays: 0,
      reviewStreak: 0,
      lastEvaluatedRecordFailed: false,
    };
    return {
      ...t,
      _id: tid,
      groupId: t.groupId ? String(t.groupId) : null,
      statusName: t.statusId ? statusNameById.get(String(t.statusId)) || "Chưa rõ" : "Chưa rõ",
      lastEvaluatedRecordFailed: stats.lastEvaluatedRecordFailed,
    };
  });
  const focusTaskIdSet = new Set(
    selectFocusTasks(focusCandidates, {
      today,
      mode: studyMode,
      topicGroupId: options.topicGroupId,
      topicTaskId: options.topicTaskId,
      maxCount: 5,
    }).map((t) => t._id)
  );

  // Field coverage stats + excluded tracker for manifest (R2)
  const filledSet = new Set<string>();
  const emptyCheckSet = new Set<string>([
    "description",
    "knowledge",
    "practice",
    "notes",
    "nextReviewDate",
    "dueDate",
    "startTime",
    "endTime",
    "relatedTasks",
    "customValues",
    "checklistItems",
    "learningHistory",
  ]);
  const excluded: AiPromptManifest["excluded"] = [];

  for (const at of archivedTasks) {
    excluded.push({
      kind: "task",
      id: String(at._id),
      label: at.title,
      reason: "Đã lưu trữ",
    });
  }

  // Group tasks for manifest tree
  const manifestGroupMap = new Map<string, AiPromptManifestGroup>();
  let totalChecklistCount = 0;

  const taskDetailBlocks = scopeTasks.map((t, idx) => {
    const tid = String(t._id);
    const gId = t.groupId ? String(t.groupId) : null;
    const gName = gId ? groupNameById.get(gId) || "Chưa phân nhóm" : "Chưa phân nhóm";
    const stName = t.statusId ? statusNameById.get(String(t.statusId)) || "Chưa rõ" : "Chưa rõ";
    const stats = statsByTaskId.get(tid)!;
    const isFocusTask = focusTaskIdSet.has(tid);
    const focusLabel = isFocusTask ? " ★ TRỌNG TÂM GỢI Ý" : "";
    const typeLabel = t.taskType === "daily" ? "daily" : "main";

    const lines: string[] = [
      `${idx + 1}. taskId="${tid}" | type=${typeLabel} | "${t.title}"${focusLabel}`,
      `   ${includeGroups ? `Nhóm: ${gName} | ` : ""}Trạng thái: ${stName} | Mức: ${t.masteryLevel} | independentDays=${stats.independentDays} | reviewStreak=${stats.reviewStreak}`,
    ];

    const dateParts = [
      t.nextReviewDate ? `Ngày ôn: ${t.nextReviewDate}` : "",
      t.dueDate ? `Hạn: ${t.dueDate}` : "",
      t.startTime || t.endTime
        ? `Giờ: ${t.startTime || "?"}–${t.endTime || "?"}`
        : "",
    ].filter(Boolean);
    if (dateParts.length) lines.push(`   ${dateParts.join(" | ")}`);

    if (t.nextReviewDate) filledSet.add("nextReviewDate");
    if (t.dueDate) filledSet.add("dueDate");
    if (t.startTime) filledSet.add("startTime");
    if (t.endTime) filledSet.add("endTime");
    if (t.description) {
      filledSet.add("description");
      lines.push(`   Mô tả: ${t.description}`);
    }
    if (t.knowledge) {
      filledSet.add("knowledge");
      lines.push(`   Kiến thức cần nắm: ${t.knowledge}`);
    }
    if (t.practice) {
      filledSet.add("practice");
      lines.push(`   Bài tập thực hành: ${t.practice}`);
    }
    if (t.notes) {
      filledSet.add("notes");
      lines.push(`   Ghi chú chung: ${t.notes}`);
    }

    const rels = (t.relatedTaskIds ?? [])
      .map((rid) => {
        const rs = String(rid);
        const rTitle = allTaskTitleById.get(rs);
        return rTitle ? `${rTitle} (id="${rs}")` : null;
      })
      .filter(Boolean);
    if (rels.length > 0) {
      filledSet.add("relatedTasks");
      lines.push(`   Liên quan: ${rels.join(", ")}`);
    }

    const cfLines = formatCustomValuesForPrompt(customFields, t.customValues);
    if (cfLines.length > 0) {
      filledSet.add("customValues");
      lines.push(`   Thuộc tính riêng:\n${cfLines.join("\n")}`);
    }

    const { lines: checkLines, excludedCompleted } = includeChecklists
      ? formatChecklistForPrompt(t.checklistItems ?? [], {
          focusIds: focusChecklistIdSet,
          includeCompleted: includeCompletedChecklist,
        })
      : { lines: [] as string[], excludedCompleted: [] as Array<{ id: string; title: string }> };
    if (!includeChecklists && (t.checklistItems?.length ?? 0) > 0) {
      excluded.push({
        kind: "checklist",
        id: tid,
        label: `${t.title} (${t.checklistItems.length} mục)`,
        reason: "Đã bỏ tick Checklist",
      });
    }
    for (const ex of excludedCompleted) {
      excluded.push({
        kind: "checklist",
        id: ex.id,
        label: `${t.title} → ${ex.title}`,
        reason: "Đã tắt tùy chọn kèm checklist đã hoàn thành",
      });
    }
    if (checkLines.length > 0) {
      filledSet.add("checklistItems");
      lines.push(`   Checklist:\n${checkLines.join("\n")}`);
      totalChecklistCount += checkLines.length;
    }

    // Add to manifest tree
    const gKey = gId ?? "__ungrouped__";
    if (!manifestGroupMap.has(gKey)) {
      manifestGroupMap.set(gKey, { id: gId, name: gName, tasks: [] });
    }
    manifestGroupMap.get(gKey)!.tasks.push({
      id: tid,
      title: t.title,
      taskType: t.taskType,
      isFocus: isFocusTask,
      checklistItems: (t.checklistItems ?? [])
        .filter((ci) => includeCompletedChecklist || !ci.isCompleted)
        .map((ci) => ({
          id: String(ci._id),
          title: ci.title,
          isCompleted: ci.isCompleted,
          isFocus: focusChecklistIdSet.has(String(ci._id)),
        })),
    });

    return lines.join("\n");
  });

  // Select history PER TASK (R5.7 + R5.10):
  // If user selected sessionIds, include those for tasks present in them;
  // ANY task NOT present in selected sessionIds still gets its own latest 3 sessions!
  const includedSessionIds = new Set<string>();
  const historyBlocks: string[] = [];

  if (!includeSessions) {
    excluded.push({
      kind: "history",
      label: "Toàn bộ lịch sử buổi học",
      reason: "Đã bỏ tick Buổi đã học",
    });
  }
  for (const t of scopeTasks) {
    if (!includeSessions) break;
    const tid = String(t._id);
    const taskRecs = recordsByTaskId.get(tid) ?? [];
    if (taskRecs.length === 0) continue;

    let chosenRecs: typeof taskRecs;
    if (explicitSessionIds.size > 0) {
      const fromSelected = taskRecs.filter((r) =>
        explicitSessionIds.has(String(r.sessionId))
      );
      if (fromSelected.length > 0) {
        chosenRecs = fromSelected;
        const omitted = taskRecs.length - fromSelected.length;
        if (omitted > 0) {
          excluded.push({
            kind: "history",
            id: tid,
            label: `${t.title}: ${omitted} buổi khác`,
            reason: "Ngoài danh sách buổi học tham chiếu đã chọn",
          });
        }
      } else {
        // R5.10: task not in selected sessionIds STILL gets its own latest 3 sessions
        chosenRecs = taskRecs.slice(0, 3);
        const omitted = taskRecs.length - chosenRecs.length;
        if (omitted > 0) {
          excluded.push({
            kind: "history",
            id: tid,
            label: `${t.title}: ${omitted} buổi cũ hơn`,
            reason: "Vượt giới hạn 3 buổi gần nhất mỗi học phần",
          });
        }
      }
    } else {
      chosenRecs = taskRecs.slice(0, 3);
      const omitted = taskRecs.length - chosenRecs.length;
      if (omitted > 0) {
        excluded.push({
          kind: "history",
          id: tid,
          label: `${t.title}: ${omitted} buổi cũ hơn`,
          reason: "Vượt giới hạn 3 buổi gần nhất mỗi học phần",
        });
      }
    }

    filledSet.add("learningHistory");
    const recLines = chosenRecs.map((r) => {
      const sess = sessionById.get(String(r.sessionId))!;
      includedSessionIds.add(String(sess._id));
      const parts: string[] = [
        `  - [${sess.sessionDate}] "${sess.title}" (sessionId="${sess._id}") | Mức ${r.masteryBefore}→${r.masteryAfter} | hỗ trợ=${r.assistanceLevel}`,
      ];
      if (r.activities) parts.push(`    Đã làm: ${r.activities}`);
      if (r.results) parts.push(`    Kết quả: ${r.results}`);
      if (r.mistakes) parts.push(`    Lỗi sai: ${r.mistakes}`);
      if (r.reviewPoints) parts.push(`    Cần ôn: ${r.reviewPoints}`);
      if (r.assessment) parts.push(`    Đánh giá: ${r.assessment}`);
      if (sess.homework) parts.push(`    Bài về nhà: ${sess.homework}`);
      if (sess.nextSessionPlan) parts.push(`    Kế hoạch buổi sau: ${sess.nextSessionPlan}`);

      if (r.exercises && r.exercises.length > 0) {
        const exLines = r.exercises.map(
          (ex) =>
            `      • id="${ex._id}" | ${ex.title}${ex.score !== null && ex.score !== undefined ? ` | ${ex.score}đ` : ""}${ex.executionVerified ? " | Đã chạy xác minh" : ""}${ex.result ? ` | ${ex.result}` : ""}`
        );
        parts.push(`    Bài tập:\n${exLines.join("\n")}`);
      }

      // R2: include ALL questions whose result is non-empty AND NOT "Đúng"
      const wrongQuestions = (r.questions ?? []).filter((q) => {
        const res = (q.result ?? "").trim();
        return res !== "" && res.toLowerCase() !== "đúng";
      });
      if (wrongQuestions.length > 0) {
        const qLines = wrongQuestions.map(
          (q) =>
            `      • id="${q._id}" | [${q.result}] ${q.question}${q.userAnswer ? ` | Trả lời: ${q.userAnswer}` : ""}${q.expectedAnswer ? ` | Đáp án: ${q.expectedAnswer}` : ""}`
        );
        parts.push(`    Câu hỏi chưa đúng:\n${qLines.join("\n")}`);
      }
      return parts.join("\n");
    });

    historyBlocks.push(`### ${t.title} (taskId="${tid}")\n${recLines.join("\n")}`);
  }

  // Flag explicit sessionIds that didn't link to any task in scope
  for (const sid of explicitSessionIds) {
    if (!includedSessionIds.has(sid)) {
      const sDoc = sessionById.get(sid);
      if (sDoc) {
        excluded.push({
          kind: "session",
          id: sid,
          label: `[${sDoc.sessionDate}] ${sDoc.title}`,
          reason: "Không có bản ghi cho học phần nào trong phạm vi đã chọn",
        });
      }
    }
  }

  const manifestSessions: AiPromptManifestSession[] = Array.from(includedSessionIds)
    .map((sid) => sessionById.get(sid)!)
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
    .map((s) => ({
      id: String(s._id),
      sessionDate: s.sessionDate,
      title: s.title,
    }));

  const masteryDefsText =
    masteryLevels.length > 0
      ? masteryLevels
          .map((m) => `- Mức ${m.level}: ${m.name}${m.description ? ` — ${m.description}` : ""}`)
          .join("\n")
      : "- Mức 0: Chưa học\n- Mức 1: Hiểu lý thuyết\n- Mức 2: Cần xem mẫu\n- Mức 3: Tự code độc lập\n- Mức 4: Áp dụng & giải thích được";

  const statusNames =
    statuses.length > 0
      ? statuses.map((s) => s.name).join(" | ")
      : "(Chưa có trạng thái)";

  const focusNotes: string[] = [];
  if (focusChecklistIdSet.size > 0) {
    const pickedTitles: string[] = [];
    for (const t of scopeTasks) {
      for (const ci of t.checklistItems ?? []) {
        if (focusChecklistIdSet.has(String(ci._id))) {
          pickedTitles.push(`${t.title} → ${ci.title}`);
        }
      }
    }
    if (pickedTitles.length > 0) {
      focusNotes.push(
        `Checklist cần bám sát (${pickedTitles.length}): ${pickedTitles.slice(0, 10).join("; ")}${pickedTitles.length > 10 ? ` ... (+${pickedTitles.length - 10} mục đánh dấu ★ TRỌNG TÂM bên dưới)` : ""}`
      );
    }
  }
  if (explicitSessionIds.size > 0) {
    const pickedSessions = Array.from(explicitSessionIds)
      .map((sid) => sessionById.get(sid))
      .filter(Boolean)
      .map((s) => `[${s!.sessionDate}] ${s!.title}`);
    if (pickedSessions.length > 0) {
      focusNotes.push(`Buổi học đã học bám sát: ${pickedSessions.join("; ")}`);
    }
  }

  const baseTopic =
    options.topicLabel?.trim() ||
    (options.topicTaskId ? allTaskTitleById.get(options.topicTaskId) : undefined) ||
    (options.topicGroupId ? groupNameById.get(options.topicGroupId) : undefined) ||
    options.scopeLabel?.trim() ||
    (groupIdFilterSet || taskIdFilterSet
      ? `Phạm vi tùy chọn (${scopeTasks.length} học phần)`
      : `Tiến độ tất cả (${scopeTasks.length} học phần)`);

  const topicDisplay =
    focusNotes.length > 0 ? `${baseTopic} | ${focusNotes.join(" | ")}` : baseTopic;

  const vars = {
    DATE: today,
    MINUTES: String(minutes),
    MODE: studyMode,
    TOPIC: topicDisplay,
    WORKSPACE: workspace?.name || "Workspace",
    LIST: list.name,
    MASTERY_DEFINITIONS: masteryDefsText,
    STATUS_NAMES: statusNames,
    CUSTOM_FIELDS: formatCustomFieldsForPrompt(customFields),
    TASKS_FULL_DETAIL:
      taskDetailBlocks.length > 0
        ? taskDetailBlocks.join("\n\n")
        : "(Chưa có học phần nào trong phạm vi)",
    RECENT_SESSIONS:
      historyBlocks.length > 0
        ? historyBlocks.join("\n\n")
        : "(Chưa có lịch sử buổi học nào cho các học phần này)",
  };

  const prompt = renderPromptVariables(
    `${DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT}\n\n${DEFAULT_CSHARP_UNITY_START_PROMPT}`,
    vars
  );

  // R3 & R5.10: targetSessionId ONLY (NOT sessionIds!) pre-fills session.sessionId
  const jsonTemplate = buildRealProgressJsonTemplate({
    today,
    minutes,
    targetSessionId: options.targetSessionId,
    statuses,
    customFields,
    tasks: scopeTasks,
  });

  const progressUpdatePrompt = `${PROGRESS_UPDATE_GUIDE}\n\n\`\`\`json\n${jsonTemplate}\n\`\`\``;

  const manifest: AiPromptManifest = {
    groups: Array.from(manifestGroupMap.values()),
    sessions: manifestSessions,
    fieldStats: {
      filled: Array.from(emptyCheckSet).filter((k) => filledSet.has(k)),
      empty: Array.from(emptyCheckSet).filter((k) => !filledSet.has(k)),
    },
    excluded,
    totalChars: prompt.length,
  };

  return {
    prompt,
    progressUpdatePrompt,
    jsonTemplate,
    manifest,
    taskCount: scopeTasks.length,
    groupCount: manifest.groups.length,
    checklistCount: totalChecklistCount,
    selectedSessionCount: manifestSessions.length,
  };
}

// ============================================================================
// Preview Progress Update
// ============================================================================

export async function previewAiProgressUpdate(
  listId: string,
  rawText: string
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const payload = parseProgressPayload(rawText);
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [statuses, customFields, tasks] = await Promise.all([
    Status.find({ workspaceId: list.workspaceId, isArchived: false }).lean(),
    CustomField.find({ listId, isArchived: false }).lean(),
    Task.find({ listId, isArchived: false }).lean(),
  ]);

  const taskById = new Map(tasks.map((t) => [String(t._id), t]));
  const tasksByNormTitle = buildByNormMap(tasks, (t) => t.title);
  const statusByNormName = new Map(
    statuses.map((s) => [normalizeText(s.name), s])
  );

  let targetSessionDoc = null;
  if (payload.session?.sessionId) {
    if (!isValidObjectId(payload.session.sessionId)) {
      throw new BadRequestError(
        `session.sessionId "${payload.session.sessionId}" không hợp lệ`
      );
    }
    targetSessionDoc = await LearningSession.findOne({
      _id: payload.session.sessionId,
      isArchived: false,
    }).lean();
    if (!targetSessionDoc) {
      throw new NotFoundError(
        `Không tìm thấy buổi học sessionId "${payload.session.sessionId}"`
      );
    }
  }

  const sessionDate =
    payload.session?.sessionDate ||
    targetSessionDoc?.sessionDate ||
    getTodayDateString();

  const resolvedTaskIds: string[] = [];

  const items = await Promise.all(
    payload.updates.map(async (u) => {
      const res = resolveTaskByRef(taskById, tasksByNormTitle, {
        taskId: u.taskId,
        taskTitle: u.taskTitle,
      });
      if (!res.matched) {
        return {
          matched: false,
          ambiguous: res.ambiguous,
          taskTitle: u.taskTitle,
          error: res.reason,
          rawUpdate: u,
        };
      }
      const task = res.item;
      resolvedTaskIds.push(String(task._id));

      const currentStatus =
        statuses.find((s) => String(s._id) === String(task.statusId))?.name ||
        "—";
      const nextStatusDoc = u.statusName
        ? statusByNormName.get(normalizeText(u.statusName))
        : null;

      const filteredCustom = filterProgressCustomValuesPatch(u.customValues);
      let customError: string | null = null;
      if (Object.keys(filteredCustom).length > 0) {
        const cfCheck = validateCustomValues(customFields, {
          ...(task.customValues ?? {}),
          ...filteredCustom,
        });
        if (!cfCheck.valid) {
          customError = cfCheck.errors.join("; ");
        }
      }

      const targetMastery = u.masteryAfter ?? task.masteryLevel;
      const assistance: AssistanceLevel =
        (u.assistanceLevel as AssistanceLevel | undefined) ?? "unknown";
      const masteryCheck =
        targetMastery >= 3 && targetMastery > task.masteryLevel
          ? evaluateMasteryPromotion(
              targetMastery,
              await getTaskMasteryEvidence(String(task._id)),
              { sessionDate, assistanceLevel: assistance }
            )
          : null;

      const checkPreview = applyProgressChecklistOps(
        (task.checklistItems ?? []).map((ci) => ({
          _id: ci._id,
          title: ci.title,
          isCompleted: ci.isCompleted,
          position: ci.position,
          completedAt: ci.completedAt,
        })),
        {
          checklistUpdates: u.checklistUpdates,
          addChecklistItems: u.addChecklistItems,
          newChecklistItems: u.newChecklistItems,
        }
      );

      return {
        matched: true,
        ambiguous: false,
        taskId: String(task._id),
        taskTitle: task.title,
        taskType: task.taskType,
        currentStatus,
        nextStatus: nextStatusDoc?.name || (u.statusName ? `${u.statusName} (không khớp)` : currentStatus),
        statusFound: u.statusName ? Boolean(nextStatusDoc) : true,
        masteryBefore: task.masteryLevel,
        masteryAfter: targetMastery,
        masteryCheck,
        nextReviewBefore: task.nextReviewDate,
        nextReviewAfter: u.nextReviewDate ?? task.nextReviewDate,
        notesChanged: u.notes !== undefined,
        notesAfter: u.notes,
        customValuesPatch: filteredCustom,
        customError,
        checklistAdded: checkPreview.added,
        checklistSkippedDuplicates: checkPreview.skippedDuplicates,
        checklistUpdated: checkPreview.updated,
        checklistUnmatched: checkPreview.unmatched,
        checklistAmbiguous: checkPreview.ambiguous,
        activities: u.activities,
        results: u.results,
        mistakes: u.mistakes,
        reviewPoints: u.reviewPoints,
        assessment: u.assessment,
        assistanceLevel: u.assistanceLevel,
        masteryEvidence: u.masteryEvidence,
        exercises: u.exercises ?? [],
        questions: u.questions ?? [],
        rawUpdate: u,
      };
    })
  );

  const duplicateWarning = payload.session
    ? await detectDuplicateSession(
        list.workspaceId,
        payload.session,
        resolvedTaskIds
      )
    : null;

  return {
    kind: "progress" as const,
    session: payload.session
      ? { ...payload.session, isUpdateExisting: Boolean(targetSessionDoc) }
      : {
          title: `Cập nhật tiến độ (${sessionDate})`,
          sessionDate,
          isUpdateExisting: false,
        },
    duplicateWarning,
    items,
    payload,
  };
}

// ============================================================================
// Apply Progress Update (R1 + R5.1/R5.2/R5.4/R5.8/R5.9)
// ============================================================================

export async function applyAiProgressUpdate(
  listId: string,
  rawPayload: unknown,
  options?: {
    overrides?: Record<string, { confirm: true; reason: string }>;
    allowDuplicateSession?: boolean;
  }
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  const parsed = progressPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new BadRequestError(
      `Dữ liệu Tiến độ không hợp lệ: ${formatZodIssues(parsed.error)}`,
      parsed.error.issues
    );
  }
  const payload = parsed.data;

  await connectDB();
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [statuses, customFields, tasks] = await Promise.all([
    Status.find({ workspaceId: list.workspaceId, isArchived: false }).lean(),
    CustomField.find({ listId, isArchived: false }).lean(),
    Task.find({ listId, isArchived: false }).lean(),
  ]);

  const taskById = new Map(tasks.map((t) => [String(t._id), t]));
  const tasksByNormTitle = buildByNormMap(tasks, (t) => t.title);
  const statusByNormName = new Map(
    statuses.map((s) => [normalizeText(s.name), s])
  );

  let existingSession = null;
  if (payload.session?.sessionId) {
    if (!isValidObjectId(payload.session.sessionId)) {
      throw new BadRequestError("session.sessionId không hợp lệ");
    }
    existingSession = await LearningSession.findOne({
      _id: payload.session.sessionId,
      isArchived: false,
    }).lean();
    if (!existingSession) {
      throw new NotFoundError(
        `Không tìm thấy buổi học sessionId "${payload.session.sessionId}"`
      );
    }
  }

  const sessionDate =
    payload.session?.sessionDate ||
    existingSession?.sessionDate ||
    getTodayDateString();

  // Resolve & validate all task updates BEFORE starting transaction
  const resolved = await Promise.all(
    payload.updates.map(async (u) => {
      const res = resolveTaskByRef(taskById, tasksByNormTitle, {
        taskId: u.taskId,
        taskTitle: u.taskTitle,
      });
      if (!res.matched) {
        throw new BadRequestError(res.reason);
      }
      const task = res.item;
      const tid = String(task._id);

      const targetMastery = u.masteryAfter ?? task.masteryLevel;
      const assistance: AssistanceLevel =
        (u.assistanceLevel as AssistanceLevel | undefined) ?? "unknown";
      const override = options?.overrides?.[tid];
      let overrideReason = "";

      if (targetMastery >= 3 && targetMastery > task.masteryLevel) {
        const evidence = await getTaskMasteryEvidence(tid);
        const promo = evaluateMasteryPromotion(targetMastery, evidence, {
          sessionDate,
          assistanceLevel: assistance,
        });
        if (!promo.eligible) {
          if (!override?.confirm) {
            throw new UnprocessableError(
              `Task "${task.title}": ${promo.warning}`,
              { taskId: tid, masteryCheck: promo }
            );
          }
          if (!override.reason?.trim()) {
            throw new BadRequestError(
              `Task "${task.title}" cần lý do ghi đè mức thành thạo`
            );
          }
          overrideReason = override.reason.trim();
        }
      }

      const filteredCustom = filterProgressCustomValuesPatch(u.customValues);
      let mergedCustom: Record<string, unknown> | undefined;
      if (Object.keys(filteredCustom).length > 0) {
        const cfCheck = validateCustomValues(customFields, {
          ...(task.customValues ?? {}),
          ...filteredCustom,
        });
        if (!cfCheck.valid) {
          throw new BadRequestError(
            `Task "${task.title}" customValues không hợp lệ`,
            cfCheck.errors
          );
        }
        mergedCustom = {
          ...(task.customValues ?? {}),
          ...cfCheck.sanitized,
        };
      }

      const nextStatusDoc = u.statusName
        ? statusByNormName.get(normalizeText(u.statusName))
        : null;

      return {
        u,
        task,
        targetMastery,
        overrideReason,
        mergedCustom,
        nextStatusDoc,
      };
    })
  );

  // Duplicate session guard (R4 + R5.1)
  if (!existingSession && payload.session && !options?.allowDuplicateSession) {
    const dup = await detectDuplicateSession(
      list.workspaceId,
      payload.session,
      resolved.map((r) => String(r.task._id))
    );
    if (dup) {
      throw new ConflictError(
        `${dup.reason}. Chọn cập nhật buổi học cũ hoặc xác nhận vẫn tạo buổi mới.`,
        dup
      );
    }
  }

  return withTransaction(async (dbSession) => {
    let targetSessionId: mongoose.Types.ObjectId;

    if (existingSession) {
      // Non-destructive patch — undefined/""/null NEVER overwrite existing fields (R5.2 & R5.8)!
      const patch: Record<string, unknown> = {};
      const s = payload.session!;
      if (s.title) patch.title = s.title;
      if (s.sessionDate) patch.sessionDate = s.sessionDate;
      if (s.startedAt !== undefined) patch.startedAt = new Date(s.startedAt);
      if (s.endedAt !== undefined) patch.endedAt = new Date(s.endedAt);
      if (s.durationMinutes !== undefined) patch.durationMinutes = s.durationMinutes;
      if (s.summary !== undefined) patch.summary = s.summary;
      if (s.strengths !== undefined) patch.strengths = s.strengths;
      if (s.weaknesses !== undefined) patch.weaknesses = s.weaknesses;
      if (s.effortScore !== undefined) patch.effortScore = s.effortScore;
      if (s.resultScore !== undefined) patch.resultScore = s.resultScore;
      if (s.forgettingRisk !== undefined) patch.forgettingRisk = s.forgettingRisk;
      if (s.forgettingReason !== undefined) patch.forgettingReason = s.forgettingReason;
      if (s.homework !== undefined) patch.homework = s.homework;
      if (s.nextSessionPlan !== undefined) patch.nextSessionPlan = s.nextSessionPlan;
      if (s.commitMessage !== undefined) patch.commitMessage = s.commitMessage;
      if (s.auditNotes !== undefined) patch.auditNotes = s.auditNotes;

      if (Object.keys(patch).length > 0) {
        await LearningSession.findByIdAndUpdate(
          existingSession._id,
          { $set: patch },
          { session: dbSession }
        );
      }
      targetSessionId = existingSession._id as mongoose.Types.ObjectId;
    } else {
      const s = payload.session;
      const [created] = await LearningSession.create(
        [
          {
            workspaceId: list.workspaceId,
            title: s?.title || `Buổi học ${list.name} (${sessionDate})`,
            sessionDate,
            startedAt: s?.startedAt ? new Date(s.startedAt) : null,
            endedAt: s?.endedAt ? new Date(s.endedAt) : null,
            durationMinutes: s?.durationMinutes ?? null,
            summary: s?.summary ?? "",
            strengths: s?.strengths ?? "",
            weaknesses: s?.weaknesses ?? "",
            effortScore: s?.effortScore ?? null,
            resultScore: s?.resultScore ?? null,
            // Default ONLY on create (R5.8)!
            forgettingRisk: s?.forgettingRisk ?? "medium",
            forgettingReason: s?.forgettingReason ?? "",
            homework: s?.homework ?? "",
            nextSessionPlan: s?.nextSessionPlan ?? "",
            commitMessage: s?.commitMessage ?? "",
            auditNotes: s?.auditNotes ?? "",
            isArchived: false,
          },
        ],
        { session: dbSession }
      );
      targetSessionId = created._id as mongoose.Types.ObjectId;
    }

    let updatedCount = 0;
    let upsertedRecords = 0;

    for (const item of resolved) {
      const { u, task, targetMastery, overrideReason, mergedCustom, nextStatusDoc } =
        item;

      // R5.4: ADD first, THEN checklistUpdates
      const checkRes = applyProgressChecklistOps(
        (task.checklistItems ?? []).map((ci) => ({
          _id: ci._id,
          title: ci.title,
          isCompleted: ci.isCompleted,
          position: ci.position,
          completedAt: ci.completedAt,
        })),
        {
          checklistUpdates: u.checklistUpdates,
          addChecklistItems: u.addChecklistItems,
          newChecklistItems: u.newChecklistItems,
        }
      );

      // STRICT R1 Task patch — ONLY Progress-allowed fields!
      const taskPatch: Record<string, unknown> = {
        checklistItems: checkRes.nextItems,
      };
      if (u.masteryAfter !== undefined) taskPatch.masteryLevel = targetMastery;
      if (nextStatusDoc) taskPatch.statusId = nextStatusDoc._id;
      if (u.nextReviewDate !== undefined) taskPatch.nextReviewDate = u.nextReviewDate;
      if (u.notes !== undefined) taskPatch.notes = u.notes;
      if (mergedCustom !== undefined) taskPatch.customValues = mergedCustom;

      await Task.findByIdAndUpdate(
        task._id,
        { $set: taskPatch },
        { session: dbSession }
      );

      // Upsert LearningRecord by (sessionId, taskId, isArchived: false) — R4 & R5.2/R5.8/R5.9
      const existingRec = await LearningRecord.findOne({
        sessionId: targetSessionId,
        taskId: task._id,
        isArchived: false,
      })
        .session(dbSession)
        .lean();

      const hasRecordContent = Boolean(
        u.activities !== undefined ||
          u.results !== undefined ||
          u.mistakes !== undefined ||
          u.reviewPoints !== undefined ||
          u.assessment !== undefined ||
          u.masteryEvidence !== undefined ||
          (u.assistanceLevel !== undefined && u.assistanceLevel !== "unknown") ||
          (u.exercises && u.exercises.length > 0) ||
          (u.questions && u.questions.length > 0) ||
          (u.masteryAfter !== undefined && targetMastery !== task.masteryLevel) ||
          overrideReason
      );

      if (existingRec) {
        const recPatch: Record<string, unknown> = {};
        // R5.9: NEVER overwrite masteryBefore on existing record!
        if (u.activities !== undefined) recPatch.activities = u.activities;
        if (u.results !== undefined) recPatch.results = u.results;
        if (u.mistakes !== undefined) recPatch.mistakes = u.mistakes;
        if (u.reviewPoints !== undefined) recPatch.reviewPoints = u.reviewPoints;
        if (u.assessment !== undefined) recPatch.assessment = u.assessment;
        if (u.masteryAfter !== undefined) recPatch.masteryAfter = u.masteryAfter;
        if (u.masteryEvidence !== undefined) recPatch.masteryEvidence = u.masteryEvidence;
        if (overrideReason) recPatch.masteryOverrideReason = overrideReason;
        // R5.8: "unknown" must NOT overwrite a specific existing assistanceLevel!
        if (
          u.assistanceLevel !== undefined &&
          (u.assistanceLevel !== "unknown" || existingRec.assistanceLevel === "unknown")
        ) {
          recPatch.assistanceLevel = u.assistanceLevel;
        }
        if (u.nextReviewDate !== undefined) recPatch.nextReviewDate = u.nextReviewDate;

        if (u.exercises && u.exercises.length > 0) {
          recPatch.exercises = mergeByIdOrKey(
            existingRec.exercises ?? [],
            u.exercises,
            {
              getExistingKey: (e) => e.title,
              getIncomingKey: (e) => e.title,
              mergeItem: (oldE, inc) => ({
                ...oldE,
                title: inc.title || oldE.title,
                description: inc.description ?? oldE.description,
                code: inc.code ?? oldE.code,
                codeUrl: inc.codeUrl ?? oldE.codeUrl,
                result: inc.result ?? oldE.result,
                score: inc.score !== undefined ? inc.score : oldE.score,
                executionVerified:
                  inc.executionVerified !== undefined
                    ? inc.executionVerified
                    : oldE.executionVerified,
              }),
              createItem: (inc) => ({
                _id: new mongoose.Types.ObjectId(),
                title: inc.title,
                description: inc.description ?? "",
                code: inc.code ?? "",
                codeUrl: inc.codeUrl ?? "",
                result: inc.result ?? "",
                score: inc.score ?? null,
                executionVerified: inc.executionVerified ?? false,
              }),
            }
          );
        }

        if (u.questions && u.questions.length > 0) {
          recPatch.questions = mergeByIdOrKey(
            existingRec.questions ?? [],
            u.questions,
            {
              getExistingKey: (q) => q.question,
              getIncomingKey: (q) => q.question,
              mergeItem: (oldQ, inc) => ({
                ...oldQ,
                question: inc.question || oldQ.question,
                userAnswer: inc.userAnswer ?? oldQ.userAnswer,
                expectedAnswer: inc.expectedAnswer ?? oldQ.expectedAnswer,
                result: inc.result ?? oldQ.result,
                feedback: inc.feedback ?? oldQ.feedback,
              }),
              createItem: (inc) => ({
                _id: new mongoose.Types.ObjectId(),
                question: inc.question,
                userAnswer: inc.userAnswer ?? "",
                expectedAnswer: inc.expectedAnswer ?? "",
                result: inc.result ?? "",
                feedback: inc.feedback ?? "",
              }),
            }
          );
        }

        if (Object.keys(recPatch).length > 0) {
          await LearningRecord.findByIdAndUpdate(
            existingRec._id,
            { $set: recPatch },
            { session: dbSession }
          );
          upsertedRecords++;
        }
      } else if (hasRecordContent) {
        await LearningRecord.create(
          [
            {
              sessionId: targetSessionId,
              taskId: task._id,
              activities: u.activities ?? "",
              results: u.results ?? "",
              mistakes: u.mistakes ?? "",
              reviewPoints: u.reviewPoints ?? "",
              assessment: u.assessment ?? "",
              masteryBefore: task.masteryLevel,
              masteryAfter: targetMastery,
              masteryEvidence: u.masteryEvidence ?? "",
              masteryOverrideReason: overrideReason,
              // Default ONLY on create (R5.8)!
              assistanceLevel: u.assistanceLevel ?? "unknown",
              nextReviewDate: u.nextReviewDate ?? task.nextReviewDate,
              exercises: (u.exercises ?? []).map((ex) => ({
                _id: new mongoose.Types.ObjectId(),
                title: ex.title,
                description: ex.description ?? "",
                code: ex.code ?? "",
                codeUrl: ex.codeUrl ?? "",
                result: ex.result ?? "",
                score: ex.score ?? null,
                executionVerified: ex.executionVerified ?? false,
              })),
              questions: (u.questions ?? []).map((q) => ({
                _id: new mongoose.Types.ObjectId(),
                question: q.question,
                userAnswer: q.userAnswer ?? "",
                expectedAnswer: q.expectedAnswer ?? "",
                result: q.result ?? "",
                feedback: q.feedback ?? "",
              })),
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
        upsertedRecords++;
      }

      updatedCount++;
    }

    return {
      kind: "progress" as const,
      sessionId: String(targetSessionId),
      isUpdatedExistingSession: Boolean(existingSession),
      updatedCount,
      upsertedRecords,
    };
  });
}
