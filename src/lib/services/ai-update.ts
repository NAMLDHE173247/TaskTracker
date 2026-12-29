import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  LearningRecord,
  LearningSession,
  List,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import { validateCustomValues } from "@/lib/domain/custom-fields";
import { getTodayDateString, isValidDateString } from "@/lib/domain/dates";
import {
  DEFAULT_CSHARP_UNITY_END_PROMPT,
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
  END_SESSION_JSON_TEMPLATE,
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
  NotFoundError,
  UnprocessableError,
} from "@/lib/services/errors";
import { getTaskMasteryEvidence } from "@/lib/services/tasks";

function preprocessOptionalNumber(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? n : val;
  }
  return val;
}

function preprocessNullableNumber(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : val;
  }
  return val;
}

function preprocessBoolean(val: unknown): unknown {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const t = val.trim().toLowerCase();
    if (t === "true") return true;
    if (t === "false") return false;
  }
  return val;
}

function preprocessNullableDateString(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return null;
    return t;
  }
  return val;
}

const optionalInt = (min: number, max?: number) => {
  let num = z.number().int().min(min);
  if (max !== undefined) num = num.max(max);
  return z.preprocess(preprocessOptionalNumber, num.optional());
};

const nullableInt = (min: number, max: number) =>
  z.preprocess(
    preprocessNullableNumber,
    z.number().int().min(min).max(max).nullable().optional()
  );

const nullableFloat = (min: number, max: number) =>
  z.preprocess(
    preprocessNullableNumber,
    z.number().min(min).max(max).nullable().optional()
  );

const safeBoolean = z.preprocess(preprocessBoolean, z.boolean());
const safeOptionalBoolean = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : preprocessBoolean(v)),
  z.boolean().optional()
);

const aiUpdateSchema = z.object({
  session: z
    .object({
      title: z.string().trim().min(1).max(200),
      sessionDate: z
        .string()
        .trim()
        .refine((d) => isValidDateString(d), "sessionDate must be YYYY-MM-DD"),
      durationMinutes: nullableInt(0, 1440),
      summary: z.string().max(8000).optional(),
      strengths: z.string().max(4000).optional(),
      weaknesses: z.string().max(4000).optional(),
      effortScore: nullableFloat(0, 10),
      resultScore: nullableFloat(0, 10),
      forgettingRisk: z.enum(["low", "medium", "high"]).optional(),
      forgettingReason: z.string().max(2000).optional(),
      homework: z.string().max(4000).optional(),
      nextSessionPlan: z.string().max(4000).optional(),
      commitMessage: z.string().max(1000).optional(),
      auditNotes: z.string().max(4000).optional(),
    })
    .optional(),
  updates: z
    .array(
      z.object({
        taskId: z.string().optional(),
        taskTitle: z.string().trim().min(1),
        masteryAfter: optionalInt(0, 4),
        statusName: z.string().optional(),
        nextReviewDate: z.preprocess(
          preprocessNullableDateString,
          z
            .string()
            .refine((d) => isValidDateString(d), "nextReviewDate must be YYYY-MM-DD")
            .nullable()
            .optional()
        ),
        knowledge: z.string().max(4000).optional(),
        practice: z.string().max(4000).optional(),
        notes: z.string().max(8000).optional(),
        checklistUpdates: z
          .array(
            z.object({
              title: z.string().trim().min(1),
              isCompleted: safeBoolean,
            })
          )
          .optional(),
        newChecklistItems: z.array(z.string().trim().min(1)).optional(),
        activities: z.string().optional(),
        results: z.string().optional(),
        mistakes: z.string().optional(),
        reviewPoints: z.string().optional(),
        assessment: z.string().optional(),
        assistanceLevel: z
          .enum(["none", "hint", "guided", "solution", "unknown"])
          .optional(),
        masteryEvidence: z.string().optional(),
        exercises: z
          .array(
            z.object({
              title: z.string().trim().min(1),
              description: z.string().optional(),
              code: z.string().optional(),
              result: z.string().optional(),
              score: nullableFloat(0, 100),
              executionVerified: safeOptionalBoolean,
            })
          )
          .optional(),
        questions: z
          .array(
            z.object({
              question: z.string().trim().min(1),
              userAnswer: z.string().optional(),
              expectedAnswer: z.string().optional(),
              result: z.string().optional(),
              feedback: z.string().optional(),
            })
          )
          .optional(),
        customValues: z.record(z.string(), z.unknown()).optional(),
        confirmOverride: safeOptionalBoolean,
        masteryOverrideReason: z.string().optional(),
      })
    )
    .min(1, "Cần ít nhất 1 mục trong updates"),
});

export function parseAiUpdatePayload(rawText: string): AiUpdatePayload {
  const parsedJson = extractJsonFromAiResponse(rawText);
  const parsed = aiUpdateSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new BadRequestError("JSON không đúng cấu trúc yêu cầu", parsed.error.issues);
  }
  return parsed.data;
}

export type AiUpdatePayload = z.infer<typeof aiUpdateSchema>;

export function extractJsonFromAiResponse(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new BadRequestError(
      "Không thể đọc JSON từ nội dung đã dán. Hãy đảm bảo AI trả về đúng khối JSON hợp lệ."
    );
  }
}

export interface AiPromptScopeOptions {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  scopeLabel?: string;
  minutes?: number;
  studyMode?: string;
  topicGroupId?: string;
  topicTaskId?: string;
  topicLabel?: string;
}

export async function generateAiProgressPrompt(
  listId: string,
  taskIdOrOptions?: string | AiPromptScopeOptions
) {
  const options: AiPromptScopeOptions =
    typeof taskIdOrOptions === "string"
      ? { taskId: taskIdOrOptions }
      : taskIdOrOptions ?? {};

  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  if (options.taskId && !isValidObjectId(options.taskId)) {
    throw new BadRequestError("Invalid taskId ObjectId");
  }
  for (const tid of options.taskIds ?? []) {
    if (!isValidObjectId(tid)) {
      throw new BadRequestError("Invalid taskIds ObjectId");
    }
  }
  for (const gid of options.groupIds ?? []) {
    if (!isValidObjectId(gid)) {
      throw new BadRequestError("Invalid groupIds ObjectId");
    }
  }
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const taskQuery: Record<string, unknown> = options.taskId
    ? { _id: options.taskId, listId, isArchived: false }
    : { listId, taskType: "main", isArchived: false };

  if (!options.taskId && options.taskIds && options.taskIds.length > 0) {
    taskQuery._id = { $in: options.taskIds };
  }
  if (!options.taskId && options.groupIds && options.groupIds.length > 0) {
    taskQuery.groupId = { $in: options.groupIds };
  }

  const [workspace, statuses, groups, tasks] = await Promise.all([
    Workspace.findById(list.workspaceId).lean(),
    Status.find({ workspaceId: list.workspaceId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
    Group.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Task.find(taskQuery).sort({ position: 1 }).lean(),
  ]);

  const statusNameById = new Map(statuses.map((s) => [String(s._id), s.name]));
  const groupNameById = new Map(groups.map((g) => [String(g._id), g.name]));
  const statusNames = statuses.map((s) => s.name).join(" | ");
  const today = getTodayDateString();
  const minutes =
    typeof options.minutes === "number" && options.minutes > 0
      ? options.minutes
      : 60;
  const studyMode = options.studyMode?.trim() || "Ôn tập";

  const taskIds = tasks.map((t) => t._id);
  const rawRecords =
    taskIds.length > 0
      ? await LearningRecord.find({
          taskId: { $in: taskIds },
          isArchived: false,
        })
          .sort({ createdAt: -1 })
          .lean()
      : [];

  const sessionIds = Array.from(
    new Set(rawRecords.map((r) => String(r.sessionId)))
  );
  const sessions =
    sessionIds.length > 0
      ? await LearningSession.find({
          _id: { $in: sessionIds },
          isArchived: false,
        })
          .sort({ sessionDate: -1, createdAt: -1 })
          .lean()
      : [];

  const sessionById = new Map(sessions.map((s) => [String(s._id), s]));
  const recordsByTaskId = new Map<string, typeof rawRecords>();
  const recordsBySessionId = new Map<string, typeof rawRecords>();

  for (const r of rawRecords) {
    const tid = String(r.taskId);
    const sid = String(r.sessionId);
    const tList = recordsByTaskId.get(tid) ?? [];
    tList.push(r);
    recordsByTaskId.set(tid, tList);

    const sList = recordsBySessionId.get(sid) ?? [];
    sList.push(r);
    recordsBySessionId.set(sid, sList);
  }

  const statsByTaskId = new Map(
    tasks.map((t) => {
      const tid = String(t._id);
      const recs = (recordsByTaskId.get(tid) ?? []).map((r) => {
        const sess = sessionById.get(String(r.sessionId));
        return {
          sessionDate: sess?.sessionDate || "",
          assistanceLevel: r.assistanceLevel,
          exercises: r.exercises,
          questions: r.questions,
          createdAt: r.createdAt,
        };
      });
      return [tid, computeTaskLearningStats(recs, today)];
    })
  );

  // 1. TASK_OVERVIEW
  const taskOverviewLines =
    tasks.length > 0
      ? tasks.map((t) => {
          const gName = t.groupId
            ? groupNameById.get(String(t.groupId)) || "Chưa phân nhóm"
            : "Chưa phân nhóm";
          const stName =
            statusNameById.get(String(t.statusId)) || "Chưa rõ";
          return `${t._id} | ${t.title} | ${gName} | Mức ${t.masteryLevel} | ${stName} | ${t.nextReviewDate || "chưa có"}`;
        })
      : ["(Chưa có task nào)"];

  // 2. FOCUS_TASKS (max 5)
  const focusCandidates = tasks.map((t) => {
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
      statusName: statusNameById.get(String(t.statusId)) || "Chưa rõ",
      lastEvaluatedRecordFailed: stats.lastEvaluatedRecordFailed,
    };
  });

  const focusTasks = selectFocusTasks(focusCandidates, {
    today,
    mode: studyMode,
    topicGroupId: options.topicGroupId,
    topicTaskId: options.topicTaskId,
    maxCount: 5,
  });

  const focusTaskLines =
    focusTasks.length > 0
      ? focusTasks.map((t, idx) => {
          const stats = statsByTaskId.get(t._id)!;
          const recs = recordsByTaskId.get(t._id) ?? [];
          const latestRec = recs[0];
          const checks = t.checklistItems
            .map((c) => `  - [${c.isCompleted ? "x" : " "}] ${c.title}`)
            .join("\n");
          const parts = [
            `${idx + 1}. taskId="${t._id}" | ${t.title} | Mức=${t.masteryLevel} | ${t.statusName} | Ngày ôn=${t.nextReviewDate || "chưa có"} | independentDays=${stats.independentDays} | reviewStreak=${stats.reviewStreak}`,
          ];
          if (checks) parts.push(`  Checklist:\n${checks}`);
          if (t.knowledge) parts.push(`  Knowledge: ${t.knowledge}`);
          if (t.practice) parts.push(`  Practice: ${t.practice}`);
          if (latestRec?.mistakes) parts.push(`  Lỗi gần nhất: ${latestRec.mistakes}`);
          if (latestRec?.reviewPoints) parts.push(`  Điểm cần ôn: ${latestRec.reviewPoints}`);
          return parts.join("\n");
        })
      : ["(Chưa có task trọng tâm)"];

  // 3. RECENT_SESSIONS (max 3, without full exercises.code)
  const taskTitleById = new Map(tasks.map((t) => [String(t._id), t.title]));
  const recentSessions = sessions.slice(0, 3);
  const recentSessionLines =
    recentSessions.length > 0
      ? recentSessions.map((s, idx) => {
          const sRecs = recordsBySessionId.get(String(s._id)) ?? [];
          const recSummary = sRecs
            .map((r) => {
              const title = taskTitleById.get(String(r.taskId)) || "Task";
              const pieces = [
                r.activities ? `Đã làm: ${r.activities}` : "",
                r.mistakes ? `Lỗi: ${r.mistakes}` : "",
              ].filter(Boolean);
              return `  - ${title}${pieces.length ? ` (${pieces.join(" | ")})` : ""}`;
            })
            .join("\n");
          return `${idx + 1}. [${s.sessionDate}] ${s.title}${s.summary ? `\n  Tóm tắt: ${s.summary}` : ""}${s.weaknesses ? `\n  Điểm yếu: ${s.weaknesses}` : ""}${recSummary ? `\n${recSummary}` : ""}`;
        })
      : ["(Chưa có buổi học nào trước đó)"];

  // 4. HOMEWORK_AND_PLAN
  const latestSession = sessions[0];
  const homeworkAndPlan = latestSession
    ? [
        latestSession.homework ? `- Bài về nhà: ${latestSession.homework}` : "",
        latestSession.nextSessionPlan
          ? `- Kế hoạch buổi sau: ${latestSession.nextSessionPlan}`
          : "",
      ]
        .filter(Boolean)
        .join("\n") || "(Không có bài về nhà / kế hoạch hẹn trước)"
    : "(Chưa có buổi học trước đó)";

  const topicDisplay =
    options.topicLabel?.trim() ||
    (options.topicTaskId ? taskTitleById.get(options.topicTaskId) : undefined) ||
    (options.topicGroupId ? groupNameById.get(options.topicGroupId) : undefined) ||
    "(Không chỉ định)";

  const vars = {
    DATE: today,
    MINUTES: String(minutes),
    MODE: studyMode,
    TOPIC: topicDisplay,
    WORKSPACE: workspace?.name || "Workspace",
    LIST: list.name,
    STATUS_NAMES: statusNames,
    TASK_OVERVIEW: taskOverviewLines.join("\n"),
    FOCUS_TASKS: focusTaskLines.join("\n\n"),
    RECENT_SESSIONS: recentSessionLines.join("\n"),
    HOMEWORK_AND_PLAN: homeworkAndPlan,
  };

  const prompt = renderPromptVariables(
    `${DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT}\n\n${DEFAULT_CSHARP_UNITY_START_PROMPT}`,
    vars
  );
  const backupEndPrompt = renderPromptVariables(
    DEFAULT_CSHARP_UNITY_END_PROMPT,
    vars
  );
  const jsonTemplate = renderPromptVariables(END_SESSION_JSON_TEMPLATE, vars);

  return { prompt, backupEndPrompt, jsonTemplate, taskCount: tasks.length };
}

export async function previewAiProgressUpdate(
  listId: string,
  rawText: string
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const parsedData = parseAiUpdatePayload(rawText);

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [statuses, customFields, tasks] = await Promise.all([
    Status.find({ workspaceId: list.workspaceId, isArchived: false }).lean(),
    CustomField.find({ listId, isArchived: false }).lean(),
    Task.find({ listId, isArchived: false }).lean(),
  ]);

  const taskById = new Map(tasks.map((t) => [String(t._id), t]));
  const taskByTitle = new Map(
    tasks.map((t) => [t.title.trim().toLowerCase(), t])
  );
  const statusByName = new Map(
    statuses.map((s) => [s.name.trim().toLowerCase(), s])
  );

  const sessionDate =
    parsedData.session?.sessionDate || getTodayDateString();

  const previewItems = await Promise.all(
    parsedData.updates.map(async (u) => {
      const matchedTask =
        (u.taskId && isValidObjectId(u.taskId) ? taskById.get(u.taskId) : undefined) ||
        taskByTitle.get(u.taskTitle.trim().toLowerCase());

      if (!matchedTask) {
        return {
          matched: false,
          taskTitle: u.taskTitle,
          error: `Không tìm thấy task "${u.taskTitle}" trong List này`,
          rawUpdate: u,
        };
      }

      const currentStatus =
        statuses.find((s) => String(s._id) === String(matchedTask.statusId))
          ?.name || "—";
      const nextStatusDoc = u.statusName
        ? statusByName.get(u.statusName.trim().toLowerCase())
        : null;

      let customError: string | null = null;
      if (u.customValues && Object.keys(u.customValues).length > 0) {
        const cfCheck = validateCustomValues(customFields, {
          ...(matchedTask.customValues ?? {}),
          ...u.customValues,
        });
        if (!cfCheck.valid) {
          customError = cfCheck.errors.join("; ");
        }
      }

      const evidence = await getTaskMasteryEvidence(String(matchedTask._id));
      const targetMastery = u.masteryAfter ?? matchedTask.masteryLevel;
      const assistance: AssistanceLevel = u.assistanceLevel ?? "unknown";
      const masteryCheck =
        targetMastery >= 3 && targetMastery > matchedTask.masteryLevel
          ? evaluateMasteryPromotion(targetMastery, evidence, {
              sessionDate,
              assistanceLevel: assistance,
            })
          : null;

      const matchedCheckChanges = (u.checklistUpdates ?? []).map((cu) => {
        const item = matchedTask.checklistItems.find(
          (ci) => ci.title.trim().toLowerCase() === cu.title.trim().toLowerCase()
        );
        return {
          title: cu.title,
          isCompleted: cu.isCompleted,
          found: Boolean(item),
        };
      });

      return {
        matched: true,
        taskId: String(matchedTask._id),
        taskTitle: matchedTask.title,
        currentStatus,
        nextStatus: nextStatusDoc?.name || (u.statusName ? `${u.statusName} (không khớp)` : currentStatus),
        statusFound: u.statusName ? Boolean(nextStatusDoc) : true,
        masteryBefore: matchedTask.masteryLevel,
        masteryAfter: targetMastery,
        masteryCheck,
        nextReviewBefore: matchedTask.nextReviewDate,
        nextReviewAfter:
          u.nextReviewDate !== undefined
            ? u.nextReviewDate
            : matchedTask.nextReviewDate,
        matchedCheckChanges,
        newChecklistItems: u.newChecklistItems ?? [],
        results: u.results || "",
        activities: u.activities || "",
        mistakes: u.mistakes || "",
        customError,
        rawUpdate: u,
      };
    })
  );

  return {
    session: parsedData.session || {
      title: `Cập nhật tiến độ (${sessionDate})`,
      sessionDate,
    },
    items: previewItems,
    payload: parsedData,
  };
}

export async function applyAiProgressUpdate(
  listId: string,
  payload: AiUpdatePayload
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [statuses, customFields, tasks] = await Promise.all([
    Status.find({ workspaceId: list.workspaceId, isArchived: false }).lean(),
    CustomField.find({ listId, isArchived: false }).lean(),
    Task.find({ listId, isArchived: false }).lean(),
  ]);

  const taskById = new Map(tasks.map((t) => [String(t._id), t]));
  const taskByTitle = new Map(
    tasks.map((t) => [t.title.trim().toLowerCase(), t])
  );
  const statusByName = new Map(
    statuses.map((s) => [s.name.trim().toLowerCase(), s])
  );

  const sessionDate = payload.session?.sessionDate || getTodayDateString();

  // Pre-check mastery promotion & custom values before transaction
  const resolvedUpdates = await Promise.all(
    payload.updates.map(async (u) => {
      const task =
        (u.taskId && isValidObjectId(u.taskId) ? taskById.get(u.taskId) : undefined) ||
        taskByTitle.get(u.taskTitle.trim().toLowerCase());
      if (!task) {
        throw new NotFoundError(`Không tìm thấy task "${u.taskTitle}" trong List`);
      }

      const targetMastery = u.masteryAfter ?? task.masteryLevel;
      const assistance: AssistanceLevel = u.assistanceLevel ?? "unknown";
      if (targetMastery >= 3 && targetMastery > task.masteryLevel) {
        const evidence = await getTaskMasteryEvidence(String(task._id));
        const promo = evaluateMasteryPromotion(targetMastery, evidence, {
          sessionDate,
          assistanceLevel: assistance,
        });
        if (!promo.eligible) {
          if (!u.confirmOverride) {
            throw new UnprocessableError(
              `Task "${task.title}": ${promo.warning}`,
              { taskId: String(task._id), masteryCheck: promo }
            );
          }
          if (!u.masteryOverrideReason?.trim()) {
            throw new BadRequestError(
              `Task "${task.title}" cần lý do ghi đè mức thành thạo`
            );
          }
        }
      }

      let mergedCustom: Record<string, unknown> | undefined;
      if (u.customValues && Object.keys(u.customValues).length > 0) {
        const cfCheck = validateCustomValues(customFields, {
          ...(task.customValues ?? {}),
          ...u.customValues,
        });
        if (!cfCheck.valid) {
          throw new BadRequestError(
            `Task "${task.title}" customValues không hợp lệ`,
            cfCheck.errors
          );
        }
        mergedCustom = cfCheck.sanitized;
      }

      const nextStatusDoc = u.statusName
        ? statusByName.get(u.statusName.trim().toLowerCase())
        : null;

      return { u, task, targetMastery, assistance, mergedCustom, nextStatusDoc };
    })
  );

  return withTransaction(async (dbSession) => {
    const [createdSession] = await LearningSession.create(
      [
        {
          workspaceId: list.workspaceId,
          title:
            payload.session?.title ||
            `Buổi học ${list.name} (${sessionDate})`,
          sessionDate,
          durationMinutes: payload.session?.durationMinutes ?? null,
          summary: payload.session?.summary ?? "",
          strengths: payload.session?.strengths ?? "",
          weaknesses: payload.session?.weaknesses ?? "",
          effortScore: payload.session?.effortScore ?? null,
          resultScore: payload.session?.resultScore ?? null,
          forgettingRisk: payload.session?.forgettingRisk ?? "medium",
          forgettingReason: payload.session?.forgettingReason ?? "",
          homework: payload.session?.homework ?? "",
          nextSessionPlan: payload.session?.nextSessionPlan ?? "",
          commitMessage: payload.session?.commitMessage ?? "",
          auditNotes: payload.session?.auditNotes ?? "",
          isArchived: false,
        },
      ],
      { session: dbSession }
    );

    const updatedTasks = [];
    for (const item of resolvedUpdates) {
      const { u, task, targetMastery, assistance, mergedCustom, nextStatusDoc } =
        item;

      const updatedChecklist = task.checklistItems.map((ci) => ({
        ...ci,
      }));
      for (const cu of u.checklistUpdates ?? []) {
        const idx = updatedChecklist.findIndex(
          (ci) =>
            ci.title.trim().toLowerCase() === cu.title.trim().toLowerCase()
        );
        if (idx !== -1) {
          updatedChecklist[idx].isCompleted = cu.isCompleted;
          updatedChecklist[idx].completedAt = cu.isCompleted
            ? new Date()
            : null;
        }
      }
      for (const newTitle of u.newChecklistItems ?? []) {
        const already = updatedChecklist.some(
          (ci) =>
            ci.title.trim().toLowerCase() === newTitle.trim().toLowerCase()
        );
        if (!already) {
          updatedChecklist.push({
            _id: new mongoose.Types.ObjectId(),
            title: newTitle,
            isCompleted: false,
            position: updatedChecklist.length,
            completedAt: null,
          });
        }
      }

      const hasRecordContent = Boolean(
        u.activities ||
          u.results ||
          u.mistakes ||
          u.reviewPoints ||
          u.assessment ||
          u.exercises?.length ||
          u.questions?.length ||
          targetMastery !== task.masteryLevel
      );

      if (hasRecordContent) {
        await LearningRecord.create(
          [
            {
              sessionId: createdSession._id,
              taskId: task._id,
              activities: u.activities ?? "",
              results: u.results ?? "",
              mistakes: u.mistakes ?? "",
              reviewPoints: u.reviewPoints ?? "",
              assessment: u.assessment ?? "",
              masteryBefore: task.masteryLevel,
              masteryAfter: targetMastery,
              masteryEvidence: u.masteryEvidence ?? "",
              masteryOverrideReason: u.masteryOverrideReason ?? "",
              assistanceLevel: assistance,
              nextReviewDate:
                u.nextReviewDate !== undefined
                  ? u.nextReviewDate
                  : task.nextReviewDate,
              exercises: u.exercises ?? [],
              questions: u.questions ?? [],
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
      }

      const taskPatch: Record<string, unknown> = {
        masteryLevel: targetMastery,
        checklistItems: updatedChecklist,
      };
      if (nextStatusDoc) taskPatch.statusId = nextStatusDoc._id;
      if (u.nextReviewDate !== undefined) {
        taskPatch.nextReviewDate = u.nextReviewDate;
      }
      if (u.knowledge !== undefined) taskPatch.knowledge = u.knowledge;
      if (u.practice !== undefined) taskPatch.practice = u.practice;
      if (u.notes !== undefined) taskPatch.notes = u.notes;
      if (mergedCustom !== undefined) {
        taskPatch.customValues = mergedCustom;
      }

      const savedTask = await Task.findByIdAndUpdate(
        task._id,
        { $set: taskPatch },
        { returnDocument: "after", session: dbSession }
      ).lean();

      updatedTasks.push(savedTask);
    }

    return {
      sessionId: String(createdSession._id),
      updatedCount: updatedTasks.length,
    };
  });
}

// ============================================================================
// Structure / Component AI Update (Giai đoạn, Nội dung học, Checklist khung)
// ============================================================================

export type AiUpdateMode = "progress" | "structure";

const aiStructureGroupSchema = z.object({
  action: z
    .enum(["upsert", "create", "update", "rename", "archive"])
    .optional(),
  groupId: z.string().optional(),
  name: z.string().trim().min(1).max(200),
  newName: z.string().trim().min(1).max(200).optional(),
  color: z.string().trim().max(40).optional(),
  description: z.string().max(2000).optional(),
  position: optionalInt(0),
});

const aiStructureTaskSchema = z.object({
  action: z
    .enum(["upsert", "create", "update", "move", "archive"])
    .optional(),
  taskId: z.string().optional(),
  title: z.string().trim().min(1).max(300),
  newTitle: z.string().trim().min(1).max(300).optional(),
  groupName: z.string().trim().max(200).nullable().optional(),
  position: optionalInt(0),
  description: z.string().max(4000).optional(),
  knowledge: z.string().max(4000).optional(),
  practice: z.string().max(4000).optional(),
  checklistItems: z.array(z.string().trim().min(1)).optional(),
  addChecklistItems: z.array(z.string().trim().min(1)).optional(),
  removeChecklistItems: z.array(z.string().trim().min(1)).optional(),
});

const aiStructureSchema = z
  .object({
    summary: z.string().max(2000).optional(),
    groups: z.array(aiStructureGroupSchema).optional(),
    tasks: z.array(aiStructureTaskSchema).optional(),
  })
  .refine(
    (d) =>
      (d.groups && d.groups.length > 0) || (d.tasks && d.tasks.length > 0),
    "Cần ít nhất 1 mục trong groups hoặc tasks"
  );

export type AiStructurePayload = z.infer<typeof aiStructureSchema>;

export function parseAiStructurePayload(rawText: string): AiStructurePayload {
  const parsedJson = extractJsonFromAiResponse(rawText);
  const parsed = aiStructureSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new BadRequestError(
      "JSON không đúng cấu trúc yêu cầu",
      parsed.error.issues
    );
  }
  return parsed.data;
}

function normalizeScopeOptions(
  taskIdOrOptions?: string | AiPromptScopeOptions
): AiPromptScopeOptions {
  return typeof taskIdOrOptions === "string"
    ? { taskId: taskIdOrOptions }
    : taskIdOrOptions ?? {};
}

export async function generateAiStructurePrompt(
  listId: string,
  taskIdOrOptions?: string | AiPromptScopeOptions
) {
  const options = normalizeScopeOptions(taskIdOrOptions);
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  if (options.taskId && !isValidObjectId(options.taskId)) {
    throw new BadRequestError("Invalid taskId ObjectId");
  }
  for (const tid of options.taskIds ?? []) {
    if (!isValidObjectId(tid)) {
      throw new BadRequestError("Invalid taskIds ObjectId");
    }
  }
  for (const gid of options.groupIds ?? []) {
    if (!isValidObjectId(gid)) {
      throw new BadRequestError("Invalid groupIds ObjectId");
    }
  }
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const taskQuery: Record<string, unknown> = options.taskId
    ? { _id: options.taskId, listId, isArchived: false }
    : { listId, taskType: "main", isArchived: false };
  if (!options.taskId && options.taskIds && options.taskIds.length > 0) {
    taskQuery._id = { $in: options.taskIds };
  }
  if (!options.taskId && options.groupIds && options.groupIds.length > 0) {
    taskQuery.groupId = { $in: options.groupIds };
  }

  const [workspace, groups, tasks] = await Promise.all([
    Workspace.findById(list.workspaceId).lean(),
    Group.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Task.find(taskQuery).sort({ position: 1 }).lean(),
  ]);

  const groupNameById = new Map(groups.map((g) => [String(g._id), g.name]));

  const groupLines =
    groups.length > 0
      ? groups.map(
          (g, idx) =>
            `${idx + 1}. groupId="${g._id}" | name="${g.name}" | position=${g.position} | color="${g.color}"`
        )
      : ["(Chưa có giai đoạn/nhóm nào)"];

  const taskLines =
    tasks.length > 0
      ? tasks.map((t, idx) => {
          const gName = t.groupId
            ? groupNameById.get(String(t.groupId)) || "Chưa phân nhóm"
            : "Chưa phân nhóm";
          const checks = t.checklistItems.map((c) => c.title).join(" | ");
          return `${idx + 1}. taskId="${t._id}" | title="${t.title}" | GIAI ĐOẠN="${gName}" | position=${t.position}${
            checks ? ` | checklist=[${checks}]` : ""
          }`;
        })
      : ["(Chưa có nội dung học nào)"];

  const jsonTemplate = `{
  "summary": "<tóm tắt thay đổi>",
  "groups": [
    { "action": "<create | update | rename | archive>", "groupId": "<bỏ nếu tạo mới>", "name": "<tên>", "newName": "<nếu đổi tên>", "color": "<mã hex>", "position": "<số>", "description": "<mô tả>" }
  ],
  "tasks": [
    { "action": "<create | update | move | archive>", "taskId": "<bỏ nếu tạo mới>", "title": "<tên>", "newTitle": "<nếu đổi tên>", "groupName": "<giai đoạn>", "position": "<số>", "description": "<sườn nội dung>", "knowledge": "<lý thuyết + phỏng vấn>", "practice": "<đề thực hành>", "checklistItems": [], "addChecklistItems": [], "removeChecklistItems": [] }
  ]
}`;

  const prompt = `Bạn là kiến trúc sư lộ trình học C#/Unity, mục tiêu là đủ trình độ thực tập Unity Developer.
Nhiệm vụ: chỉ cập nhật cấu trúc bảng học (giai đoạn, bài học, thứ tự, checklist). Không đụng đến điểm, mức thành thạo, nhật ký.

# HIỆN TRẠNG
Workspace: ${workspace?.name || "Workspace"} | List: ${list.name}${options.scopeLabel ? ` (Phạm vi: ${options.scopeLabel})` : ""}
Giai đoạn:
${groupLines.join("\n")}
Bài học:
${taskLines.join("\n")}

# CÁCH LÀM
1. Trước tiên đề xuất thay đổi bằng danh sách ngắn, nêu lý do, rồi chờ tôi duyệt.
2. Khi tôi nói "xuất JSON", trả về đúng 1 khối \`\`\`json, không có chữ bên ngoài.

# QUY TẮC
- Chỉ liệt kê phần cần thay đổi. Không tạo bài trùng nội dung bài đã có.
- Bài có sẵn: giữ nguyên taskId; sửa checklist bằng addChecklistItems / removeChecklistItems, KHÔNG dùng checklistItems.
- Bài mới: dùng checklistItems, tối thiểu 5 mục cụ thể, kiểm tra được, có đủ [Lý thuyết], [Phỏng vấn], [Bài tập]; kèm knowledge và practice.
- Đổi tên, di chuyển, lưu trữ: không cần gửi checklist.
- Trường không thay đổi thì bỏ hẳn, không điền giá trị mẫu.

\`\`\`json
${jsonTemplate}
\`\`\``;

  return { prompt, jsonTemplate, taskCount: tasks.length, groupCount: groups.length };
}

export async function previewAiStructureUpdate(
  listId: string,
  rawText: string
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const parsedData = parseAiStructurePayload(rawText);

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [groups, tasks] = await Promise.all([
    Group.find({ listId, isArchived: false }).lean(),
    Task.find({ listId, isArchived: false }).lean(),
  ]);

  const groupById = new Map(groups.map((g) => [String(g._id), g]));
  const groupByName = new Map(
    groups.map((g) => [g.name.trim().toLowerCase(), g])
  );
  const taskById = new Map(tasks.map((t) => [String(t._id), t]));
  const taskByTitle = new Map(
    tasks.map((t) => [t.title.trim().toLowerCase(), t])
  );

  const plannedGroupNames = new Set(
    groups.map((g) => g.name.trim().toLowerCase())
  );

  const groupChanges = (parsedData.groups ?? []).map((g) => {
    const matchedGroup =
      (g.groupId && isValidObjectId(g.groupId)
        ? groupById.get(g.groupId)
        : undefined) || groupByName.get(g.name.trim().toLowerCase());

    const resolvedAction =
      g.action === "archive"
        ? "archive"
        : g.action === "create" || !matchedGroup
          ? "create"
          : "update";

    if (resolvedAction === "create") {
      plannedGroupNames.add(g.name.trim().toLowerCase());
    } else if (resolvedAction === "update" && g.newName) {
      plannedGroupNames.add(g.newName.trim().toLowerCase());
    }

    const error =
      g.action === "archive" && !matchedGroup
        ? `Không tìm thấy giai đoạn "${g.name}" để lưu trữ`
        : undefined;

    return {
      action: resolvedAction,
      matched: Boolean(matchedGroup) || resolvedAction === "create",
      groupId: matchedGroup ? String(matchedGroup._id) : undefined,
      name: g.name,
      newName: g.newName,
      color: g.color,
      position: g.position,
      error,
    };
  });

  const taskChanges = (parsedData.tasks ?? []).map((t) => {
    const isExplicitCreate = t.action === "create";
    const matchedTask = isExplicitCreate
      ? undefined
      : (t.taskId && isValidObjectId(t.taskId)
          ? taskById.get(t.taskId)
          : undefined) || taskByTitle.get(t.title.trim().toLowerCase());

    const resolvedAction =
      t.action === "archive"
        ? "archive"
        : isExplicitCreate || !matchedTask
          ? "create"
          : "update";

    const groupBefore = matchedTask?.groupId
      ? groupById.get(String(matchedTask.groupId))?.name || "Chưa phân nhóm"
      : "Chưa phân nhóm";

    const groupAfter =
      t.groupName === null || t.groupName === ""
        ? "Chưa phân nhóm"
        : t.groupName !== undefined
          ? t.groupName
          : groupBefore;

    const willCreateGroup = Boolean(
      t.groupName && !plannedGroupNames.has(t.groupName.trim().toLowerCase())
    );
    if (willCreateGroup && t.groupName) {
      plannedGroupNames.add(t.groupName.trim().toLowerCase());
    }

    const existingTitles = new Set(
      (matchedTask?.checklistItems ?? []).map((c) => c.title.trim().toLowerCase())
    );
    const checklistAdded: string[] = [];
    const checklistRemoved: string[] = [];

    if (t.checklistItems) {
      const nextSet = new Set(
        t.checklistItems.map((c) => c.trim().toLowerCase())
      );
      for (const c of t.checklistItems) {
        if (!existingTitles.has(c.trim().toLowerCase())) checklistAdded.push(c);
      }
      for (const c of matchedTask?.checklistItems ?? []) {
        if (!nextSet.has(c.title.trim().toLowerCase())) {
          checklistRemoved.push(c.title);
        }
      }
    } else {
      for (const c of t.addChecklistItems ?? []) {
        if (!existingTitles.has(c.trim().toLowerCase())) checklistAdded.push(c);
      }
      for (const c of t.removeChecklistItems ?? []) {
        if (existingTitles.has(c.trim().toLowerCase())) checklistRemoved.push(c);
      }
    }

    const error =
      t.action === "archive" && !matchedTask
        ? `Không tìm thấy bài "${t.title}" để lưu trữ`
        : undefined;

    return {
      action: resolvedAction,
      matched: Boolean(matchedTask) || resolvedAction === "create",
      taskId: matchedTask ? String(matchedTask._id) : undefined,
      title: matchedTask ? matchedTask.title : t.title,
      newTitle: t.newTitle,
      groupBefore,
      groupAfter,
      willCreateGroup,
      position: t.position,
      checklistAdded,
      checklistRemoved,
      error,
    };
  });

  return {
    mode: "structure" as const,
    summary: parsedData.summary || "",
    groupChanges,
    taskChanges,
    payload: parsedData,
  };
}

export async function applyAiStructureUpdate(
  listId: string,
  rawPayload: unknown
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  const parsed = aiStructureSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new BadRequestError(
      "Dữ liệu thành phần không hợp lệ",
      parsed.error.issues
    );
  }
  const payload = parsed.data;

  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [groups, tasks, statuses] = await Promise.all([
    Group.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Task.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Status.find({ workspaceId: list.workspaceId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
  ]);

  const defaultStatusId = statuses[0]?._id ?? null;

  return withTransaction(async (dbSession) => {
    const groupById = new Map(groups.map((g) => [String(g._id), g]));
    const groupByName = new Map(
      groups.map((g) => [g.name.trim().toLowerCase(), g])
    );

    let createdGroups = 0;
    let updatedGroups = 0;
    let archivedGroups = 0;
    let nextGroupPos = groups.length;

    const ensureGroup = async (name: string) => {
      const key = name.trim().toLowerCase();
      const existing = groupByName.get(key);
      if (existing) return existing;
      const [created] = await Group.create(
        [
          {
            workspaceId: list.workspaceId,
            listId: list._id,
            name: name.trim(),
            description: "",
            color: "#64748b",
            position: nextGroupPos++,
            isArchived: false,
          },
        ],
        { session: dbSession }
      );
      const obj = created.toObject();
      groupById.set(String(obj._id), obj);
      groupByName.set(key, obj);
      createdGroups++;
      return obj;
    };

    for (const g of payload.groups ?? []) {
      const matched =
        (g.groupId && isValidObjectId(g.groupId)
          ? groupById.get(g.groupId)
          : undefined) || groupByName.get(g.name.trim().toLowerCase());

      if (g.action === "archive") {
        if (!matched) {
          throw new NotFoundError(`Không tìm thấy giai đoạn "${g.name}"`);
        }
        await Group.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: true, archivedAt: new Date() } },
          { session: dbSession }
        );
        archivedGroups++;
        continue;
      }

      if (g.action === "create" || !matched) {
        const [created] = await Group.create(
          [
            {
              workspaceId: list.workspaceId,
              listId: list._id,
              name: g.newName || g.name,
              description: g.description ?? "",
              color: g.color ?? "#64748b",
              position: g.position ?? nextGroupPos++,
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
        const obj = created.toObject();
        groupById.set(String(obj._id), obj);
        groupByName.set(obj.name.trim().toLowerCase(), obj);
        createdGroups++;
      } else {
        const patch: Record<string, unknown> = {};
        if (g.newName) patch.name = g.newName;
        if (g.color !== undefined) patch.color = g.color;
        if (g.description !== undefined) patch.description = g.description;
        if (g.position !== undefined) patch.position = g.position;
        if (Object.keys(patch).length > 0) {
          const saved = await Group.findByIdAndUpdate(
            matched._id,
            { $set: patch },
            { returnDocument: "after", session: dbSession }
          ).lean();
          if (saved) {
            groupById.set(String(saved._id), saved);
            if (g.newName) {
              groupByName.delete(matched.name.trim().toLowerCase());
            }
            groupByName.set(saved.name.trim().toLowerCase(), saved);
          }
          updatedGroups++;
        }
      }
    }

    const taskById = new Map(tasks.map((t) => [String(t._id), t]));
    const taskByTitle = new Map(
      tasks.map((t) => [t.title.trim().toLowerCase(), t])
    );

    let createdTasks = 0;
    let updatedTasks = 0;
    let archivedTasks = 0;
    let nextTaskPos = tasks.length;

    for (const t of payload.tasks ?? []) {
      const isExplicitCreate = t.action === "create";
      const matched = isExplicitCreate
        ? undefined
        : (t.taskId && isValidObjectId(t.taskId)
            ? taskById.get(t.taskId)
            : undefined) || taskByTitle.get(t.title.trim().toLowerCase());

      if (t.action === "archive") {
        if (!matched) {
          throw new NotFoundError(`Không tìm thấy bài "${t.title}"`);
        }
        await Task.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: true, archivedAt: new Date() } },
          { session: dbSession }
        );
        archivedTasks++;
        continue;
      }

      let resolvedGroupId: mongoose.Types.ObjectId | null | undefined =
        undefined;
      if (t.groupName === null || t.groupName === "") {
        resolvedGroupId = null;
      } else if (t.groupName) {
        const grp = await ensureGroup(t.groupName);
        resolvedGroupId = grp._id;
      }

      if (isExplicitCreate || !matched) {
        const initialChecks = (
          t.checklistItems ??
          t.addChecklistItems ??
          []
        ).map((title, idx) => ({
          _id: new mongoose.Types.ObjectId(),
          title,
          isCompleted: false,
          position: idx,
          completedAt: null,
        }));

        await Task.create(
          [
            {
              workspaceId: list.workspaceId,
              listId: list._id,
              groupId: resolvedGroupId ?? null,
              statusId: defaultStatusId,
              masteryLevel: 0,
              taskType: "main",
              title: t.newTitle || t.title,
              description: t.description ?? "",
              knowledge: t.knowledge ?? "",
              practice: t.practice ?? "",
              notes: "",
              position: t.position ?? nextTaskPos++,
              checklistItems: initialChecks,
              customValues: {},
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
        createdTasks++;
      } else {
        const patch: Record<string, unknown> = {};
        if (t.newTitle) patch.title = t.newTitle;
        if (resolvedGroupId !== undefined) patch.groupId = resolvedGroupId;
        if (t.position !== undefined) patch.position = t.position;
        if (t.description !== undefined) patch.description = t.description;
        if (t.knowledge !== undefined) patch.knowledge = t.knowledge;
        if (t.practice !== undefined) patch.practice = t.practice;

        if (t.checklistItems) {
          const existingMap = new Map(
            matched.checklistItems.map((ci) => [
              ci.title.trim().toLowerCase(),
              ci,
            ])
          );
          patch.checklistItems = t.checklistItems.map((title, idx) => {
            const old = existingMap.get(title.trim().toLowerCase());
            return old
              ? { ...old, title, position: idx }
              : {
                  _id: new mongoose.Types.ObjectId(),
                  title,
                  isCompleted: false,
                  position: idx,
                  completedAt: null,
                };
          });
        } else if (
          (t.addChecklistItems && t.addChecklistItems.length > 0) ||
          (t.removeChecklistItems && t.removeChecklistItems.length > 0)
        ) {
          const removeSet = new Set(
            (t.removeChecklistItems ?? []).map((x) => x.trim().toLowerCase())
          );
          const nextChecks = matched.checklistItems
            .filter((ci) => !removeSet.has(ci.title.trim().toLowerCase()))
            .map((ci) => ({ ...ci }));
          for (const addTitle of t.addChecklistItems ?? []) {
            const exists = nextChecks.some(
              (ci) =>
                ci.title.trim().toLowerCase() === addTitle.trim().toLowerCase()
            );
            if (!exists) {
              nextChecks.push({
                _id: new mongoose.Types.ObjectId(),
                title: addTitle,
                isCompleted: false,
                position: nextChecks.length,
                completedAt: null,
              });
            }
          }
          patch.checklistItems = nextChecks.map((ci, idx) => ({
            ...ci,
            position: idx,
          }));
        }

        if (Object.keys(patch).length > 0) {
          await Task.findByIdAndUpdate(
            matched._id,
            { $set: patch },
            { session: dbSession }
          );
          updatedTasks++;
        }
      }
    }

    const updatedCount =
      createdGroups +
      updatedGroups +
      archivedGroups +
      createdTasks +
      updatedTasks +
      archivedTasks;

    return {
      mode: "structure" as const,
      updatedCount,
      createdGroups,
      updatedGroups,
      archivedGroups,
      createdTasks,
      updatedTasks,
      archivedTasks,
    };
  });
}
