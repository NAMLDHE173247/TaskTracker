import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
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

const aiUpdateSchema = z.object({
  session: z
    .object({
      title: z.string().trim().min(1).max(200),
      sessionDate: z
        .string()
        .refine((d) => isValidDateString(d), "sessionDate must be YYYY-MM-DD"),
      durationMinutes: z.number().int().min(0).max(1440).nullable().optional(),
      summary: z.string().max(8000).optional(),
      strengths: z.string().max(4000).optional(),
      weaknesses: z.string().max(4000).optional(),
      effortScore: z.number().min(0).max(10).nullable().optional(),
      resultScore: z.number().min(0).max(10).nullable().optional(),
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
        masteryAfter: z.number().int().min(0).max(4).optional(),
        statusName: z.string().optional(),
        nextReviewDate: z
          .string()
          .refine((d) => isValidDateString(d), "nextReviewDate must be YYYY-MM-DD")
          .nullable()
          .optional(),
        knowledge: z.string().max(4000).optional(),
        practice: z.string().max(4000).optional(),
        notes: z.string().max(8000).optional(),
        checklistUpdates: z
          .array(
            z.object({
              title: z.string().trim().min(1),
              isCompleted: z.boolean(),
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
              score: z.number().min(0).max(100).nullable().optional(),
              executionVerified: z.boolean().optional(),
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
        confirmOverride: z.boolean().optional(),
        masteryOverrideReason: z.string().optional(),
      })
    )
    .min(1, "Cần ít nhất 1 mục trong updates"),
});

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

  const [workspace, statuses, customFields, tasks] = await Promise.all([
    Workspace.findById(list.workspaceId).lean(),
    Status.find({ workspaceId: list.workspaceId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
    CustomField.find({ listId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
    Task.find(taskQuery).sort({ position: 1 }).lean(),
  ]);

  const statusNames = statuses.map((s) => s.name).join(" | ");
  const today = getTodayDateString();

  const taskContextLines = tasks.map((t, idx) => {
    const done = t.checklistItems.filter((c) => c.isCompleted).length;
    const total = t.checklistItems.length;
    const stName =
      statuses.find((s) => String(s._id) === String(t.statusId))?.name ||
      "Chưa rõ";
    const checks = t.checklistItems
      .map((c) => `    - [${c.isCompleted ? "x" : " "}] ${c.title}`)
      .join("\n");
    return `${idx + 1}. taskId="${t._id}" | taskTitle="${t.title}" | Trạng thái="${stName}" | Mức=${t.masteryLevel} | Checklist=${done}/${total} | Ngày ôn=${t.nextReviewDate || "chưa có"}${
      checks ? `\n${checks}` : ""
    }`;
  });

  const customFieldsGuide =
    customFields.length > 0
      ? `\n- customValues (tùy chọn): object với đúng key của List này:\n${customFields
          .map(
            (cf) =>
              `  + "${cf.key}" (${cf.name}, kiểu: ${cf.type}${
                cf.options?.length
                  ? `, options: ${cf.options.map((o) => o.label).join(" | ")}`
                  : ""
              })`
          )
          .join("\n")}`
      : "";

  const prompt = `Bạn là trợ lý học tập đồng hành theo vòng lặp của hệ thống TaskTracker:
(1) Đọc tiến độ hiện tại + toàn bộ nhật ký các buổi học cũ (đã làm gì, lỗi sai, điểm cần ôn, bài tập trước) để dạy, giải thích, ra bài tập và hỏi kiểm tra tôi.
(2) Khi tôi học xong và yêu cầu "xuất kết quả cập nhật", bạn PHẢI tổng hợp các thông số buổi học và TRẢ VỀ DUY NHẤT 1 KHỐI JSON hợp lệ (bọc trong \`\`\`json ... \`\`\`, không kèm chữ thừa bên ngoài) để hệ thống TaskTracker tự động cập nhật dữ liệu.

=== THÔNG TIN HỆ THỐNG CẦN ĐỂ CẬP NHẬT ===
Hệ thống đang ở: Workspace "${workspace?.name || "Workspace"}" / List "${list.name}"${options.scopeLabel ? ` (Phạm vi: ${options.scopeLabel})` : ""}
Ngày hôm nay: ${today}
Các trạng thái hợp lệ (statusName): ${statusNames}
Thang mức độ thành thạo (masteryAfter):
  0 = Chưa học
  1 = Hiểu lý thuyết
  2 = Cần xem mẫu code / có gợi ý
  3 = Tự làm độc lập (QUY TẮC BẮT BUỘC: chỉ đề xuất mức 3 hoặc 4 nếu học viên có >= 2 buổi ở 2 ngày khác nhau với assistanceLevel = "none"; nếu chưa đủ 2 buổi độc lập thì giữ mức <= 2 và ghi rõ trong assessment)
  4 = Làm chủ và tối ưu

Danh sách Task & Checklist hiện có:
${taskContextLines.join("\n")}

=== CẤU TRÚC JSON BẮT BUỘC TRẢ VỀ KHI KẾT THÚC BUỔI HỌC ===
\`\`\`json
{
  "session": {
    "title": "Tên buổi học hôm nay",
    "sessionDate": "${today}",
    "durationMinutes": 45,
    "summary": "Tóm tắt nội dung buổi học",
    "strengths": "Điểm làm tốt trong buổi",
    "weaknesses": "Điểm còn yếu / chậm",
    "effortScore": 8,
    "resultScore": 8,
    "forgettingRisk": "low | medium | high",
    "forgettingReason": "Lý do đánh giá nguy cơ quên",
    "homework": "Bài tập về nhà cho buổi sau",
    "nextSessionPlan": "Kế hoạch ôn tập buổi tiếp theo"
  },
  "updates": [
    {
      "taskId": "copy chính xác taskId ở trên (hoặc ghi đúng taskTitle)",
      "taskTitle": "Tên task chính xác",
      "masteryAfter": 1,
      "statusName": "Bắt buộc chọn 1 trong: ${statusNames}",
      "nextReviewDate": "YYYY-MM-DD (ngày ôn tiếp theo, hoặc null)",
      "checklistUpdates": [
        { "title": "Copy đúng tên mục checklist ở trên", "isCompleted": true }
      ],
      "newChecklistItems": ["Mục checklist mới cần bổ sung nếu có"],
      "activities": "Buổi học đã làm gì?",
      "results": "Kết quả gần nhất đạt được (sẽ hiển thị ở cột Kết quả gần nhất)",
      "mistakes": "Lỗi hay mắc trong buổi này",
      "reviewPoints": "Điểm cần ôn tiếp ở buổi sau",
      "assessment": "Đánh giá chi tiết và lý do giữ/nâng mức thành thạo",
      "assistanceLevel": "none | hint | guided | solution",
      "masteryEvidence": "Bằng chứng thực hành cụ thể (tên bài, điểm, tự code hay xem mẫu)",
      "exercises": [
        {
          "title": "Tên bài tập",
          "description": "Mô tả ngắn đề bài",
          "code": "Đoạn code hoặc bài làm của người học (nếu có)",
          "result": "Pass/Fail và nhận xét",
          "score": 85,
          "executionVerified": true
        }
      ],
      "questions": [
        {
          "question": "Câu hỏi kiểm tra / vấn đáp",
          "userAnswer": "Câu trả lời của người học",
          "expectedAnswer": "Đáp án chuẩn",
          "result": "Đúng / Đúng một phần / Sai",
          "feedback": "Nhận xét chi tiết"
        }
      ]${customFields.length > 0 ? `,\n      "customValues": {}` : ""}
    }
  ]
}
\`\`\`${customFieldsGuide}
Lưu ý: Chỉ đưa vào mảng "updates" những task thực sự có học/ôn trong buổi này. Bạn có thể thêm "knowledge", "practice", "notes" nếu cần bổ sung kiến thức chung của task (không ghi nhật ký buổi học vào "notes" vì nhật ký đã tự động lưu ở "learning_records").

Bây giờ hãy đọc phần Tiến độ & Nhật ký ở trên (nếu có), tóm tắt nhanh điểm yếu/ngày ôn cần ưu tiên hôm nay và bắt đầu buổi học cùng tôi!`;

  return { prompt, taskCount: tasks.length };
}

export async function previewAiProgressUpdate(
  listId: string,
  rawText: string
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const parsedJson = extractJsonFromAiResponse(rawText);
  const parsed = aiUpdateSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new BadRequestError("JSON không đúng cấu trúc yêu cầu", parsed.error.issues);
  }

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
    parsed.data.session?.sessionDate || getTodayDateString();

  const previewItems = await Promise.all(
    parsed.data.updates.map(async (u) => {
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
    session: parsed.data.session || {
      title: `Cập nhật tiến độ (${sessionDate})`,
      sessionDate,
    },
    items: previewItems,
    payload: parsed.data,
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
