import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  List,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import {
  validateCustomValues,
  type CustomFieldDefinition,
  type CustomFieldType,
} from "@/lib/domain/custom-fields";
import { slugify } from "@/lib/domain/dates";
import { STRUCTURE_JSON_TEMPLATE } from "@/lib/domain/default-prompts";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";
import {
  buildByNormMap,
  extractJsonFromAiResponse,
  formatChecklistForPrompt,
  formatCustomFieldsForPrompt,
  formatCustomValuesForPrompt,
  normalizeText,
  optionalDateString,
  optionalEnum,
  optionalInt,
  optionalNonEmptyString,
  optionalTimeString,
  resolveChecklistItemByRef,
  resolveGroupByRef,
  resolveTaskByRef,
  safeOptionalBoolean,
  type AiPromptManifest,
  type AiPromptManifestGroup,
} from "@/lib/services/ai-shared";

// ============================================================================
// Strict Zod schemas for Structure flow (R1 & R5)
// NO statusName, masteryLevel, nextReviewDate, notes, isCompleted, session, exercises!
// ============================================================================

const structureGroupSchema = z
  .object({
    action: optionalEnum([
      "upsert",
      "create",
      "update",
      "rename",
      "archive",
      "restore",
    ] as const),
    groupId: optionalNonEmptyString(64),
    name: z.string().trim().min(1).max(200),
    newName: optionalNonEmptyString(200),
    color: optionalNonEmptyString(40),
    description: optionalNonEmptyString(2000),
    position: optionalInt(0),
  })
  .strict();

const customFieldOptionSchema = z
  .object({
    id: optionalNonEmptyString(80),
    label: z.string().trim().min(1).max(80),
    color: optionalNonEmptyString(20),
  })
  .strict();

const structureCustomFieldSchema = z
  .object({
    action: optionalEnum(["create", "update", "archive"] as const),
    key: z.string().trim().min(1).max(80),
    name: optionalNonEmptyString(80),
    newName: optionalNonEmptyString(80),
    type: optionalEnum([
      "text",
      "number",
      "date",
      "checkbox",
      "select",
      "multi_select",
      "url",
    ] as const),
    options: z.array(customFieldOptionSchema).optional(),
    position: optionalInt(0),
    isRequired: safeOptionalBoolean,
  })
  .strict();

const structureChecklistItemInputSchema = z.union([
  z.string().trim().min(1).max(300),
  z
    .object({
      id: optionalNonEmptyString(64),
      title: z.string().trim().min(1).max(300),
      position: optionalInt(0),
    })
    .strict(),
]);

const structureChecklistUpdateSchema = z
  .object({
    id: optionalNonEmptyString(64),
    title: optionalNonEmptyString(300),
    newTitle: optionalNonEmptyString(300),
    position: optionalInt(0),
  })
  .strict()
  .refine(
    (c) => Boolean(c.id || c.title),
    "Mỗi mục checklistUpdates phải có id hoặc title"
  );

const structureChecklistAddSchema = z.union([
  z.string().trim().min(1).max(300),
  z
    .object({
      title: z.string().trim().min(1).max(300),
      position: optionalInt(0),
    })
    .strict(),
]);

// Progress-only customValues keys — strictly blocked in Structure flow!
export const PROGRESS_ONLY_CUSTOM_VALUE_KEYS = new Set([
  "buoi_hoc_da_lam_gi",
  "loi_hay_mac_diem_can_on",
  "danh_gia_chi_tiet_bai_da_lam",
]);

function findProgressOnlyCustomValueKeys(
  customValues: Record<string, unknown> | undefined
): string[] {
  if (!customValues) return [];
  return Object.keys(customValues).filter((k) =>
    PROGRESS_ONLY_CUSTOM_VALUE_KEYS.has(k)
  );
}

const structureTaskSchema = z
  .object({
    action: optionalEnum([
      "upsert",
      "create",
      "update",
      "move",
      "archive",
      "restore",
    ] as const),
    taskId: optionalNonEmptyString(64),
    taskType: optionalEnum(["main", "daily"] as const),
    title: z.string().trim().min(1).max(300),
    newTitle: optionalNonEmptyString(300),
    // Explicit null allowed ONLY here to move a task to "Chưa phân nhóm" (R5.2)
    groupName: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().max(200).nullable().optional()
    ),
    position: optionalInt(0),
    description: optionalNonEmptyString(4000),
    knowledge: optionalNonEmptyString(4000),
    practice: optionalNonEmptyString(4000),
    dueDate: optionalDateString,
    startTime: optionalTimeString,
    endTime: optionalTimeString,
    relatedTasks: z.array(z.string().trim().min(1).max(300)).optional(),
    customValues: z.record(z.string(), z.unknown()).optional(),
    checklistItems: z.array(structureChecklistItemInputSchema).optional(),
    checklistUpdates: z.array(structureChecklistUpdateSchema).optional(),
    addChecklistItems: z.array(structureChecklistAddSchema).optional(),
    removeChecklistItems: z.array(z.string().trim().min(1).max(300)).optional(),
  })
  .strict()
  .superRefine((task, ctx) => {
    const blocked = findProgressOnlyCustomValueKeys(task.customValues);
    if (blocked.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customValues"],
        message: `Không được ghi thuộc tính tiến độ (${blocked.join(", ")}) trong luồng Thành phần — chỉ luồng Tiến độ được phép ghi.`,
      });
    }
  });

export const structurePayloadSchema = z
  .object({
    kind: z.literal("structure"),
    summary: optionalNonEmptyString(2000),
    groups: z.array(structureGroupSchema).optional(),
    customFields: z.array(structureCustomFieldSchema).optional(),
    tasks: z.array(structureTaskSchema).optional(),
  })
  .strict()
  .refine(
    (d) =>
      Boolean(
        (d.groups && d.groups.length > 0) ||
          (d.customFields && d.customFields.length > 0) ||
          (d.tasks && d.tasks.length > 0)
      ),
    "Cần ít nhất 1 mục trong groups, customFields hoặc tasks"
  );

export type StructurePayload = z.infer<typeof structurePayloadSchema>;

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((iss) => {
      const path = iss.path.join(".") || "(root)";
      if (iss.code === "unrecognized_keys") {
        return `Trường không được phép trong luồng Thành phần: ${iss.keys.join(", ")}`;
      }
      if (path === "kind") {
        return `JSON phải có "kind": "structure" (bạn có thể đã dán nhầm JSON Tiến độ)`;
      }
      return `${path}: ${iss.message}`;
    })
    .join("; ");
}

export function parseStructurePayload(rawText: string): StructurePayload {
  const parsedJson = extractJsonFromAiResponse(rawText);
  const parsed = structurePayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new BadRequestError(
      `JSON Thành phần không hợp lệ: ${formatZodIssues(parsed.error)}`,
      parsed.error.issues
    );
  }
  return parsed.data;
}

// ============================================================================
// Checklist operations — Structure ONLY (R1 + R5.4: NO isCompleted, NO silent delete!)
// Order: addChecklistItems → checklistItems merge → checklistUpdates → removeChecklistItems → normalize pos
// ============================================================================

export interface StructureChecklistLike {
  _id: mongoose.Types.ObjectId;
  title: string;
  isCompleted: boolean;
  position: number;
  completedAt: Date | null;
}

export interface StructureChecklistResult {
  nextItems: StructureChecklistLike[];
  added: string[];
  skippedDuplicates: string[];
  renamed: Array<{ from: string; to: string }>;
  removed: string[];
  unmatched: Array<{ ref: string; reason: string }>;
  ambiguous: Array<{ ref: string; reason: string }>;
}

export function applyStructureChecklistOps(
  existing: StructureChecklistLike[],
  ops: {
    checklistItems?: Array<string | { id?: string; title: string; position?: number }>;
    checklistUpdates?: Array<{
      id?: string;
      title?: string;
      newTitle?: string;
      position?: number;
    }>;
    addChecklistItems?: Array<string | { title: string; position?: number }>;
    removeChecklistItems?: string[];
  }
): StructureChecklistResult {
  const items: Array<StructureChecklistLike & { _explicitPos?: number }> =
    existing.map((ci) => ({
      _id: ci._id,
      title: ci.title,
      isCompleted: ci.isCompleted,
      position: ci.position,
      completedAt: ci.completedAt,
    }));

  const seenNorm = new Set(items.map((ci) => normalizeText(ci.title)));
  const added: string[] = [];
  const skippedDuplicates: string[] = [];
  const renamed: Array<{ from: string; to: string }> = [];
  const removed: string[] = [];
  const unmatched: Array<{ ref: string; reason: string }> = [];
  const ambiguous: Array<{ ref: string; reason: string }> = [];

  // 1. ADD FIRST (deduped against existing DB items + batch)
  for (const entry of ops.addChecklistItems ?? []) {
    const title = (typeof entry === "string" ? entry : entry.title).trim();
    const pos = typeof entry === "string" ? undefined : entry.position;
    if (!title) continue;
    const norm = normalizeText(title);
    if (seenNorm.has(norm)) {
      skippedDuplicates.push(title);
      continue;
    }
    seenNorm.add(norm);
    items.push({
      _id: new mongoose.Types.ObjectId(),
      title,
      isCompleted: false,
      position: pos ?? items.length,
      completedAt: null,
      _explicitPos: pos,
    });
    added.push(title);
  }

  // 2. Merge checklistItems (NEVER silently delete unmentioned existing items — R1!)
  for (const entry of ops.checklistItems ?? []) {
    const refObj = typeof entry === "string" ? { title: entry } : entry;
    const title = refObj.title.trim();
    if (!title) continue;

    const match = resolveChecklistItemByRef(items, {
      id: refObj.id,
      title,
    });
    if (match.matched) {
      if (normalizeText(match.item.title) !== normalizeText(title)) {
        seenNorm.delete(normalizeText(match.item.title));
        renamed.push({ from: match.item.title, to: title });
        match.item.title = title;
        seenNorm.add(normalizeText(title));
      }
      if (refObj.position !== undefined) {
        match.item._explicitPos = refObj.position;
        match.item.position = refObj.position;
      }
    } else if (!refObj.id) {
      const norm = normalizeText(title);
      if (seenNorm.has(norm)) {
        skippedDuplicates.push(title);
      } else {
        seenNorm.add(norm);
        items.push({
          _id: new mongoose.Types.ObjectId(),
          title,
          isCompleted: false,
          position: refObj.position ?? items.length,
          completedAt: null,
          _explicitPos: refObj.position,
        });
        added.push(title);
      }
    } else {
      unmatched.push({ ref: refObj.id, reason: match.reason });
    }
  }

  // 3. Apply checklistUpdates (rename preserving _id/isCompleted/completedAt + reposition)
  for (const upd of ops.checklistUpdates ?? []) {
    const res = resolveChecklistItemByRef(items, {
      id: upd.id,
      title: upd.title,
    });
    if (!res.matched) {
      const label = upd.id || upd.title || "";
      if (res.ambiguous) {
        ambiguous.push({ ref: label, reason: res.reason });
      } else {
        unmatched.push({ ref: label, reason: res.reason });
      }
      continue;
    }
    if (upd.newTitle && upd.newTitle.trim() !== "") {
      const nextTitle = upd.newTitle.trim();
      const oldTitle = res.item.title;
      if (normalizeText(oldTitle) !== normalizeText(nextTitle)) {
        seenNorm.delete(normalizeText(oldTitle));
        res.item.title = nextTitle;
        seenNorm.add(normalizeText(nextTitle));
        renamed.push({ from: oldTitle, to: nextTitle });
      }
    }
    if (upd.position !== undefined) {
      res.item._explicitPos = upd.position;
      res.item.position = upd.position;
    }
  }

  // 4. Remove ONLY items explicitly listed in removeChecklistItems
  const removeIndices = new Set<number>();
  for (const rawRef of ops.removeChecklistItems ?? []) {
    const ref = rawRef.trim();
    if (!ref) continue;
    const byId = items.findIndex((ci) => String(ci._id) === ref);
    if (byId !== -1) {
      removeIndices.add(byId);
      removed.push(items[byId].title);
      continue;
    }
    const norm = normalizeText(ref);
    const matches: number[] = [];
    items.forEach((ci, idx) => {
      if (normalizeText(ci.title) === norm) matches.push(idx);
    });
    if (matches.length === 1) {
      removeIndices.add(matches[0]);
      removed.push(items[matches[0]].title);
    } else if (matches.length > 1) {
      ambiguous.push({
        ref,
        reason: `Trùng tên checklist "${ref}" (${matches.length} mục) — cần cung cấp id`,
      });
    } else {
      unmatched.push({
        ref,
        reason: `Không tìm thấy checklist "${ref}" để xóa`,
      });
    }
  }

  const remaining = items.filter((_, idx) => !removeIndices.has(idx));

  // If any explicit position was set, sort stably by position
  const hasExplicitPos = remaining.some((ci) => ci._explicitPos !== undefined);
  const ordered = hasExplicitPos
    ? remaining
        .map((ci, origIdx) => ({ ci, origIdx }))
        .sort((a, b) => {
          const pa = a.ci._explicitPos ?? a.ci.position ?? a.origIdx;
          const pb = b.ci._explicitPos ?? b.ci.position ?? b.origIdx;
          if (pa !== pb) return pa - pb;
          return a.origIdx - b.origIdx;
        })
        .map((x) => x.ci)
    : remaining;

  return {
    nextItems: ordered.map((ci, idx) => ({
      _id: ci._id,
      title: ci.title,
      isCompleted: ci.isCompleted,
      position: idx,
      completedAt: ci.completedAt,
    })),
    added,
    skippedDuplicates,
    renamed,
    removed,
    unmatched,
    ambiguous,
  };
}

// ============================================================================
// Prompt generation
// ============================================================================

export interface AiStructurePromptOptions {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  checklistItemIds?: string[];
  includeCompletedChecklist?: boolean;
  includeGroups?: boolean;
  includeChecklists?: boolean;
  scopeLabel?: string;
}

export async function generateAiStructurePrompt(
  listId: string,
  taskIdOrOptions?: string | AiStructurePromptOptions
) {
  const options: AiStructurePromptOptions =
    typeof taskIdOrOptions === "string"
      ? { taskId: taskIdOrOptions }
      : taskIdOrOptions ?? {};

  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  for (const id of [
    options.taskId,
    ...(options.taskIds ?? []),
    ...(options.groupIds ?? []),
    ...(options.checklistItemIds ?? []),
  ]) {
    if (id && !isValidObjectId(id)) {
      throw new BadRequestError(`Invalid ObjectId: ${id}`);
    }
  }

  await connectDB();
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [workspace, allGroups, customFields, allTasks] = await Promise.all([
    Workspace.findById(list.workspaceId).lean(),
    Group.find({ listId }).sort({ position: 1 }).lean(),
    CustomField.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Task.find({ listId }).sort({ position: 1, createdAt: 1 }).lean(),
  ]);

  const activeGroups = allGroups.filter((g) => !g.isArchived);
  const archivedGroups = allGroups.filter((g) => g.isArchived);
  const activeTasks = allTasks.filter((t) => !t.isArchived);
  const archivedTasks = allTasks.filter((t) => t.isArchived);

  const taskIdSet = options.taskId
    ? new Set([options.taskId])
    : options.taskIds && options.taskIds.length > 0
      ? new Set(options.taskIds)
      : null;
  const groupIdSet =
    !options.taskId && options.groupIds && options.groupIds.length > 0
      ? new Set(options.groupIds)
      : null;

  const scopeTasks = activeTasks.filter((t) => {
    if (taskIdSet && !taskIdSet.has(String(t._id))) return false;
    if (groupIdSet && (!t.groupId || !groupIdSet.has(String(t.groupId)))) {
      return false;
    }
    return true;
  });

  const groupNameById = new Map(activeGroups.map((g) => [String(g._id), g.name]));
  const focusChecklistIdSet = new Set(options.checklistItemIds ?? []);
  const includeCompletedChecklist = options.includeCompletedChecklist !== false;
  const includeGroups = options.includeGroups !== false;
  const includeChecklists = options.includeChecklists !== false;

  const groupLines =
    activeGroups.length > 0
      ? activeGroups.map(
          (g, idx) =>
            `${idx + 1}. groupId="${g._id}" | name="${g.name}" | position=${g.position} | color="${g.color}"${g.description ? ` | description="${g.description}"` : ""}`
        )
      : ["(Chưa có giai đoạn/nhóm nào)"];

  const archivedGroupLines =
    archivedGroups.length > 0
      ? archivedGroups.map((g) => `- groupId="${g._id}" | name="${g.name}" (đã lưu trữ)`)
      : [];

  const filledSet = new Set<string>();
  const emptyCheckSet = new Set<string>([
    "description",
    "knowledge",
    "practice",
    "dueDate",
    "startTime",
    "endTime",
    "relatedTasks",
    "customValues",
    "checklistItems",
  ]);
  const excluded: AiPromptManifest["excluded"] = [];
  const manifestGroupMap = new Map<string, AiPromptManifestGroup>();
  let totalChecklistCount = 0;

  const taskLines = scopeTasks.map((t, idx) => {
    const tid = String(t._id);
    const gId = t.groupId ? String(t.groupId) : null;
    const gName = gId ? groupNameById.get(gId) || "Chưa phân nhóm" : "Chưa phân nhóm";
    if (t.description) filledSet.add("description");
    if (t.knowledge) filledSet.add("knowledge");
    if (t.practice) filledSet.add("practice");
    if (t.dueDate) filledSet.add("dueDate");
    if (t.startTime) filledSet.add("startTime");
    if (t.endTime) filledSet.add("endTime");
    if (t.relatedTaskIds && t.relatedTaskIds.length > 0) filledSet.add("relatedTasks");
    const cfLines = formatCustomValuesForPrompt(customFields, t.customValues);
    if (cfLines.length > 0) filledSet.add("customValues");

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
    totalChecklistCount += checkLines.length;
    if (checkLines.length > 0) filledSet.add("checklistItems");
    for (const ex of excludedCompleted) {
      excluded.push({
        kind: "checklist",
        id: ex.id,
        label: `${t.title} → ${ex.title}`,
        reason: "Đã tắt tùy chọn kèm checklist đã hoàn thành",
      });
    }

    const gKey = gId ?? "__ungrouped__";
    if (!manifestGroupMap.has(gKey)) {
      manifestGroupMap.set(gKey, { id: gId, name: gName, tasks: [] });
    }
    manifestGroupMap.get(gKey)!.tasks.push({
      id: tid,
      title: t.title,
      taskType: t.taskType,
      isFocus: false,
      checklistItems: (t.checklistItems ?? [])
        .filter((ci) => includeCompletedChecklist || !ci.isCompleted)
        .map((ci) => ({
          id: String(ci._id),
          title: ci.title,
          isCompleted: ci.isCompleted,
          isFocus: focusChecklistIdSet.has(String(ci._id)),
        })),
    });

    const parts = [
      `${idx + 1}. taskId="${tid}" | type=${t.taskType} | title="${t.title}" | GIAI ĐOẠN="${gName}" | position=${t.position}`,
    ];
    if (t.dueDate || t.startTime || t.endTime) {
      parts.push(
        `   Lịch: ${[t.dueDate, t.startTime && t.endTime ? `${t.startTime}-${t.endTime}` : t.startTime || t.endTime].filter(Boolean).join(" ")}`
      );
    }
    if (t.description) parts.push(`   Mô tả: ${t.description}`);
    if (t.knowledge) parts.push(`   Kiến thức: ${t.knowledge}`);
    if (t.practice) parts.push(`   Thực hành: ${t.practice}`);
    if (cfLines.length > 0) parts.push(`   Thuộc tính riêng:\n${cfLines.join("\n")}`);
    if (checkLines.length > 0) parts.push(`   Checklist:\n${checkLines.join("\n")}`);
    return parts.join("\n");
  });

  const archivedTaskLines =
    archivedTasks.length > 0
      ? archivedTasks.map((t) => `- taskId="${t._id}" | title="${t.title}" (đã lưu trữ)`)
      : [];

  for (const at of archivedTasks) {
    excluded.push({
      kind: "task",
      id: String(at._id),
      label: at.title,
      reason: "Đã lưu trữ (có thể khôi phục bằng action=\"restore\")",
    });
  }

  const prompt = `Bạn là kiến trúc sư lộ trình học C#/Unity.
Nhiệm vụ: CHỈ cập nhật THÀNH PHẦN (giai đoạn/nhóm, định nghĩa thuộc tính riêng, cấu trúc bài học, thứ tự, nội dung khung, lịch, liên kết & checklist khung).
KHÔNG đụng đến mức thành thạo, trạng thái học, ngày ôn tiếp theo, ghi chú học, isCompleted của checklist, hay lịch sử buổi học.

# HIỆN TRẠNG
Workspace: ${workspace?.name || "Workspace"} | List: ${list.name}${options.scopeLabel ? ` (Phạm vi: ${options.scopeLabel})` : ""}

## Giai đoạn đang hoạt động
${includeGroups ? groupLines.join("\n") : "(Đã bỏ tick Nhóm)"}
${includeGroups && archivedGroupLines.length ? `\n## Giai đoạn đã lưu trữ (có thể restore)\n${archivedGroupLines.join("\n")}` : ""}

## Thuộc tính riêng (Custom Fields)
${formatCustomFieldsForPrompt(customFields)}

## Học phần trong phạm vi (${scopeTasks.length})
${taskLines.length > 0 ? taskLines.join("\n\n") : "(Chưa có học phần nào)"}
${archivedTaskLines.length ? `\n## Học phần đã lưu trữ (có thể restore)\n${archivedTaskLines.join("\n")}` : ""}

# CÁCH LÀM
1. Đề xuất thay đổi ngắn gọn, nêu lý do, chờ tôi duyệt.
2. Khi tôi nói "xuất JSON", trả về ĐÚNG 1 khối \`\`\`json duy nhất theo mẫu dưới, không có chữ bên ngoài.

# QUY TẮC BẮT BUỘC
- BẮT BUỘC có "kind": "structure".
- KHÔNG được gửi statusName, masteryLevel, masteryAfter, nextReviewDate, notes, isCompleted, session, exercises, questions.
- KHÔNG được ghi customValues của buoi_hoc_da_lam_gi, loi_hay_mac_diem_can_on, danh_gia_chi_tiet_bai_da_lam (chỉ luồng Tiến độ được ghi).
- Mỗi task được sửa (update / move / archive / restore) LUÔN kèm cả taskId và title hiện tại, kể cả khi title không đổi.
- Chỉ liệt kê phần cần thay đổi; trường không đổi thì bỏ hẳn.
- Checklist:
  - Thêm mục mới: dùng addChecklistItems (chống trùng tự động).
  - Đổi tên/vị trí: dùng checklistUpdates (giữ id thật, KHÔNG gửi isCompleted).
  - Xóa mục: BẮT BUỘC liệt kê trong removeChecklistItems (checklistItems KHÔNG xóa ngầm mục cũ).
- Thứ tự xử lý khi áp dụng: addChecklistItems → checklistItems merge → checklistUpdates → removeChecklistItems.
- Chuyển task về "Chưa phân nhóm": đặt "groupName": null.

\`\`\`json
${STRUCTURE_JSON_TEMPLATE}
\`\`\``;

  const manifest: AiPromptManifest = {
    groups: Array.from(manifestGroupMap.values()),
    sessions: [],
    fieldStats: {
      filled: Array.from(emptyCheckSet).filter((k) => filledSet.has(k)),
      empty: Array.from(emptyCheckSet).filter((k) => !filledSet.has(k)),
    },
    excluded,
    totalChars: prompt.length,
  };

  return {
    prompt,
    jsonTemplate: STRUCTURE_JSON_TEMPLATE,
    manifest,
    taskCount: scopeTasks.length,
    groupCount: activeGroups.length,
    checklistCount: totalChecklistCount,
    customFieldCount: customFields.length,
  };
}

// ============================================================================
// Preview Structure Update
// ============================================================================

export async function previewAiStructureUpdate(
  listId: string,
  rawText: string
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  await connectDB();

  const payload = parseStructurePayload(rawText);
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [allGroups, customFields, allTasks] = await Promise.all([
    Group.find({ listId }).lean(),
    CustomField.find({ listId, isArchived: false }).lean(),
    Task.find({ listId }).lean(),
  ]);

  const groupById = new Map(allGroups.map((g) => [String(g._id), g]));
  const groupsByNormName = buildByNormMap(allGroups, (g) => g.name);
  const taskById = new Map(allTasks.map((t) => [String(t._id), t]));
  const tasksByNormTitle = buildByNormMap(allTasks, (t) => t.title);
  const cfByKey = new Map(customFields.map((f) => [f.key, f]));

  const plannedGroupNames = new Set(
    allGroups.filter((g) => !g.isArchived).map((g) => normalizeText(g.name))
  );
  // Track planned customFields including newly created ones (Review Focus #4!)
  const plannedCustomFields: CustomFieldDefinition[] = customFields.map((f) => ({
    key: f.key,
    name: f.name,
    type: f.type,
    options: f.options ?? [],
    isRequired: f.isRequired,
    isArchived: f.isArchived,
  }));

  const groupChanges = (payload.groups ?? []).map((g) => {
    const isExplicitCreate = g.action === "create";
    const res: ReturnType<typeof resolveGroupByRef<typeof allGroups[number]>> =
      isExplicitCreate
        ? { matched: false, ambiguous: false, reason: "" }
        : resolveGroupByRef(groupById, groupsByNormName, {
            groupId: g.groupId,
            name: g.name,
          });
    const matchedGroup = res.matched ? res.item : null;
    const resAmbiguous = !res.matched && res.ambiguous;
    const resReason = !res.matched ? res.reason : "";

    const action =
      g.action === "archive"
        ? "archive"
        : g.action === "restore"
          ? "restore"
          : isExplicitCreate || (!matchedGroup && !resAmbiguous && !g.groupId)
            ? "create"
            : "update";

    let error: string | undefined;
    if ((g.action === "archive" || g.action === "restore") && !matchedGroup) {
      error = resAmbiguous ? resReason : `Không tìm thấy nhóm "${g.name}"`;
    } else if (!isExplicitCreate && (g.groupId || resAmbiguous) && !matchedGroup) {
      error = resReason;
    }

    if (action === "create") {
      plannedGroupNames.add(normalizeText(g.newName || g.name));
    } else if (action === "update" && g.newName) {
      plannedGroupNames.add(normalizeText(g.newName));
    }

    return {
      action,
      matched: Boolean(matchedGroup) || action === "create",
      groupId: matchedGroup ? String(matchedGroup._id) : undefined,
      name: g.name,
      newName: g.newName,
      color: g.color,
      description: g.description,
      position: g.position,
      error,
    };
  });

  const customFieldChanges = (payload.customFields ?? []).map((cf) => {
    const existing = cfByKey.get(cf.key);
    const action =
      cf.action === "archive"
        ? "archive"
        : cf.action === "create" || !existing
          ? "create"
          : "update";

    let error: string | undefined;
    if (action === "archive" && !existing) {
      error = `Không tìm thấy thuộc tính key="${cf.key}"`;
    }
    if (action === "create" && (!cf.name || !cf.type)) {
      error = `Tạo mới thuộc tính "${cf.key}" cần cả name và type`;
    }

    if (action === "create" && cf.name && cf.type) {
      plannedCustomFields.push({
        key: cf.key,
        name: cf.name,
        type: cf.type as CustomFieldType,
        options: (cf.options ?? []).map((o) => ({
          id: o.id || slugify(o.label),
          label: o.label,
          color: o.color || "#64748b",
        })),
        isRequired: cf.isRequired ?? false,
        isArchived: false,
      });
    } else if (action === "archive") {
      const idx = plannedCustomFields.findIndex((x) => x.key === cf.key);
      if (idx !== -1) plannedCustomFields[idx].isArchived = true;
    }

    return {
      action,
      key: cf.key,
      name: cf.newName || cf.name || existing?.name || cf.key,
      type: cf.type || existing?.type,
      isRequired: cf.isRequired,
      error,
    };
  });

  const taskChanges = (payload.tasks ?? []).map((t) => {
    const isExplicitCreate = t.action === "create";
    const res: ReturnType<typeof resolveTaskByRef<typeof allTasks[number]>> =
      isExplicitCreate
        ? { matched: false, ambiguous: false, reason: "" }
        : resolveTaskByRef(taskById, tasksByNormTitle, {
            taskId: t.taskId,
            taskTitle: t.title,
          });
    const matchedTask = res.matched ? res.item : null;
    const resAmbiguous = !res.matched && res.ambiguous;
    const resReason = !res.matched ? res.reason : "";

    const action =
      t.action === "archive"
        ? "archive"
        : t.action === "restore"
          ? "restore"
          : isExplicitCreate || (!matchedTask && !resAmbiguous && !t.taskId)
            ? "create"
            : "update";

    let error: string | undefined;
    if ((t.action === "archive" || t.action === "restore") && !matchedTask) {
      error = resAmbiguous ? resReason : `Không tìm thấy học phần "${t.title}"`;
    } else if (!isExplicitCreate && (t.taskId || resAmbiguous) && !matchedTask) {
      error = resReason;
    }

    const groupBefore = matchedTask?.groupId
      ? groupById.get(String(matchedTask.groupId))?.name || "Chưa phân nhóm"
      : "Chưa phân nhóm";
    const groupAfter =
      t.groupName === null
        ? "Chưa phân nhóm"
        : t.groupName !== undefined
          ? t.groupName
          : groupBefore;
    const willCreateGroup = Boolean(
      t.groupName && !plannedGroupNames.has(normalizeText(t.groupName))
    );
    if (willCreateGroup && t.groupName) {
      plannedGroupNames.add(normalizeText(t.groupName));
    }

    let customError: string | null = null;
    if (t.customValues && Object.keys(t.customValues).length > 0) {
      const cfCheck = validateCustomValues(plannedCustomFields, {
        ...(matchedTask?.customValues ?? {}),
        ...t.customValues,
      });
      if (!cfCheck.valid) {
        customError = cfCheck.errors.join("; ");
      }
    }

    // Check self-link on relatedTasks
    if (t.relatedTasks && matchedTask) {
      const selfId = String(matchedTask._id);
      const hasSelf = t.relatedTasks.some(
        (ref) => ref === selfId || normalizeText(ref) === normalizeText(matchedTask.title)
      );
      if (hasSelf && !error) {
        error = `Task "${matchedTask.title}" không thể tự liên kết với chính nó`;
      }
    }

    const checkRes = applyStructureChecklistOps(
      (matchedTask?.checklistItems ?? []).map((ci) => ({
        _id: ci._id,
        title: ci.title,
        isCompleted: ci.isCompleted,
        position: ci.position,
        completedAt: ci.completedAt,
      })),
      {
        checklistItems: t.checklistItems,
        checklistUpdates: t.checklistUpdates,
        addChecklistItems: t.addChecklistItems,
        removeChecklistItems: t.removeChecklistItems,
      }
    );

    return {
      action,
      matched: Boolean(matchedTask) || action === "create",
      taskId: matchedTask ? String(matchedTask._id) : undefined,
      taskType: t.taskType || matchedTask?.taskType || "main",
      title: matchedTask ? matchedTask.title : t.title,
      newTitle: t.newTitle,
      groupBefore,
      groupAfter,
      willCreateGroup,
      position: t.position,
      dueDate: t.dueDate,
      startTime: t.startTime,
      endTime: t.endTime,
      descriptionChanged: t.description !== undefined,
      knowledgeChanged: t.knowledge !== undefined,
      practiceChanged: t.practice !== undefined,
      relatedTasks: t.relatedTasks ?? [],
      customValuesPatch: t.customValues,
      customError,
      checklistAdded: checkRes.added,
      checklistSkippedDuplicates: checkRes.skippedDuplicates,
      checklistRenamed: checkRes.renamed,
      checklistRemoved: checkRes.removed,
      checklistUnmatched: checkRes.unmatched,
      checklistAmbiguous: checkRes.ambiguous,
      error: error || customError || undefined,
    };
  });

  return {
    kind: "structure" as const,
    summary: payload.summary || "",
    groupChanges,
    customFieldChanges,
    taskChanges,
    payload,
  };
}

// ============================================================================
// Apply Structure Update (groups → customFields → tasks inside transaction!)
// ============================================================================

export async function applyAiStructureUpdate(
  listId: string,
  rawPayload: unknown
) {
  if (!isValidObjectId(listId)) {
    throw new BadRequestError("Invalid listId ObjectId");
  }
  const parsed = structurePayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new BadRequestError(
      `Dữ liệu Thành phần không hợp lệ: ${formatZodIssues(parsed.error)}`,
      parsed.error.issues
    );
  }
  const payload = parsed.data;

  await connectDB();
  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [allGroups, customFields, allTasks, statuses] = await Promise.all([
    Group.find({ listId }).sort({ position: 1 }).lean(),
    CustomField.find({ listId }).sort({ position: 1 }).lean(),
    Task.find({ listId }).sort({ position: 1 }).lean(),
    Status.find({ workspaceId: list.workspaceId, isArchived: false })
      .sort({ position: 1 })
      .lean(),
  ]);

  const defaultStatusId =
    statuses.find((s) => s.isDefault)?._id ?? statuses[0]?._id ?? null;

  return withTransaction(async (dbSession) => {
    const groupById = new Map(allGroups.map((g) => [String(g._id), g]));
    const groupsByNormName = buildByNormMap(allGroups, (g) => g.name);

    let createdGroups = 0;
    let updatedGroups = 0;
    let archivedGroups = 0;
    let restoredGroups = 0;
    let nextGroupPos = allGroups.filter((g) => !g.isArchived).length;

    const addGroupToMaps = (doc: (typeof allGroups)[number]) => {
      groupById.set(String(doc._id), doc);
      const norm = normalizeText(doc.name);
      const arr = groupsByNormName.get(norm) ?? [];
      arr.push(doc);
      groupsByNormName.set(norm, arr);
    };

    const removeGroupNameFromMap = (id: string, oldName: string) => {
      const norm = normalizeText(oldName);
      const arr = groupsByNormName.get(norm);
      if (arr) {
        groupsByNormName.set(
          norm,
          arr.filter((x) => String(x._id) !== id)
        );
      }
    };

    const ensureGroup = async (name: string) => {
      const norm = normalizeText(name);
      const candidates = (groupsByNormName.get(norm) ?? []).filter(
        (g) => !g.isArchived
      );
      if (candidates.length > 0) return candidates[0];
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
      addGroupToMaps(obj);
      createdGroups++;
      return obj;
    };

    // 1. GROUPS
    for (const g of payload.groups ?? []) {
      const isExplicitCreate = g.action === "create";
      const res: ReturnType<typeof resolveGroupByRef<typeof allGroups[number]>> =
        isExplicitCreate
          ? { matched: false, ambiguous: false, reason: "" }
          : resolveGroupByRef(groupById, groupsByNormName, {
              groupId: g.groupId,
              name: g.name,
            });
      const matched = res.matched ? res.item : null;
      const resAmbiguous = !res.matched && res.ambiguous;
      const resReason = !res.matched ? res.reason : "";

      if (g.action === "archive") {
        if (!matched) throw new NotFoundError(resReason || `Không tìm thấy nhóm "${g.name}"`);
        await Group.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: true, archivedAt: new Date() } },
          { session: dbSession }
        );
        matched.isArchived = true;
        archivedGroups++;
        continue;
      }

      if (g.action === "restore") {
        if (!matched) throw new NotFoundError(resReason || `Không tìm thấy nhóm "${g.name}"`);
        await Group.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: false, archivedAt: null } },
          { session: dbSession }
        );
        matched.isArchived = false;
        restoredGroups++;
        continue;
      }

      if (isExplicitCreate || (!matched && !g.groupId && !resAmbiguous)) {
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
        addGroupToMaps(created.toObject());
        createdGroups++;
      } else {
        if (!matched) throw new BadRequestError(resReason);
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
            if (g.newName) removeGroupNameFromMap(String(matched._id), matched.name);
            addGroupToMaps(saved);
          }
          updatedGroups++;
        }
      }
    }

    // 2. CUSTOM FIELDS — update in-memory list BEFORE validating tasks[].customValues (Review Focus #4!)
    const activeCustomFields: CustomFieldDefinition[] = customFields
      .filter((f) => !f.isArchived)
      .map((f) => ({
        key: f.key,
        name: f.name,
        type: f.type,
        options: f.options ?? [],
        isRequired: f.isRequired,
        isArchived: false,
      }));
    const cfDocByKey = new Map(customFields.map((f) => [f.key, f]));
    let createdCustomFields = 0;
    let updatedCustomFields = 0;
    let archivedCustomFields = 0;
    let nextCfPos = activeCustomFields.length;

    for (const cf of payload.customFields ?? []) {
      const existing = cfDocByKey.get(cf.key);
      if (cf.action === "archive") {
        if (!existing) {
          throw new NotFoundError(`Không tìm thấy thuộc tính key="${cf.key}"`);
        }
        await CustomField.findByIdAndUpdate(
          existing._id,
          { $set: { isArchived: true } },
          { session: dbSession }
        );
        const idx = activeCustomFields.findIndex((x) => x.key === cf.key);
        if (idx !== -1) activeCustomFields.splice(idx, 1);
        archivedCustomFields++;
        continue;
      }

      if (cf.action === "create" || !existing) {
        if (!cf.name || !cf.type) {
          throw new BadRequestError(`Tạo mới thuộc tính "${cf.key}" cần cả name và type`);
        }
        const normalizedOptions = (cf.options ?? []).map((o) => ({
          id: o.id || slugify(o.label),
          label: o.label,
          color: o.color || "#64748b",
        }));
        const [created] = await CustomField.create(
          [
            {
              listId: list._id,
              key: cf.key,
              name: cf.name,
              type: cf.type,
              options: normalizedOptions,
              position: cf.position ?? nextCfPos++,
              isRequired: cf.isRequired ?? false,
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
        const obj = created.toObject();
        cfDocByKey.set(obj.key, obj);
        activeCustomFields.push({
          key: obj.key,
          name: obj.name,
          type: obj.type,
          options: obj.options ?? [],
          isRequired: obj.isRequired,
          isArchived: false,
        });
        createdCustomFields++;
      } else {
        const patch: Record<string, unknown> = {};
        if (cf.newName || cf.name) patch.name = cf.newName || cf.name;
        if (cf.type) patch.type = cf.type;
        if (cf.options !== undefined) {
          patch.options = cf.options.map((o) => ({
            id: o.id || slugify(o.label),
            label: o.label,
            color: o.color || "#64748b",
          }));
        }
        if (cf.position !== undefined) patch.position = cf.position;
        if (cf.isRequired !== undefined) patch.isRequired = cf.isRequired;

        const saved = await CustomField.findByIdAndUpdate(
          existing._id,
          { $set: { ...patch, isArchived: false } },
          { returnDocument: "after", session: dbSession }
        ).lean();
        if (saved) {
          cfDocByKey.set(saved.key, saved);
          const idx = activeCustomFields.findIndex((x) => x.key === saved.key);
          const def: CustomFieldDefinition = {
            key: saved.key,
            name: saved.name,
            type: saved.type,
            options: saved.options ?? [],
            isRequired: saved.isRequired,
            isArchived: false,
          };
          if (idx !== -1) activeCustomFields[idx] = def;
          else activeCustomFields.push(def);
        }
        updatedCustomFields++;
      }
    }

    // 3. TASKS
    const taskById = new Map(allTasks.map((t) => [String(t._id), t]));
    const tasksByNormTitle = buildByNormMap(allTasks, (t) => t.title);
    let createdTasks = 0;
    let updatedTasks = 0;
    let archivedTasks = 0;
    let restoredTasks = 0;
    let nextTaskPos = allTasks.filter((t) => !t.isArchived).length;

    const registerTask = (doc: (typeof allTasks)[number]) => {
      taskById.set(String(doc._id), doc);
      const norm = normalizeText(doc.title);
      const arr = tasksByNormTitle.get(norm) ?? [];
      arr.push(doc);
      tasksByNormTitle.set(norm, arr);
    };

    const removeTaskTitle = (id: string, oldTitle: string) => {
      const norm = normalizeText(oldTitle);
      const arr = tasksByNormTitle.get(norm);
      if (arr) {
        tasksByNormTitle.set(
          norm,
          arr.filter((x) => String(x._id) !== id)
        );
      }
    };

    const resolveRelatedTaskIds = (
      refs: string[] | undefined,
      selfId?: string
    ): mongoose.Types.ObjectId[] | undefined => {
      if (refs === undefined) return undefined;
      const out: mongoose.Types.ObjectId[] = [];
      const seen = new Set<string>();
      for (const rawRef of refs) {
        const res = resolveTaskByRef(taskById, tasksByNormTitle, {
          taskId: isValidObjectId(rawRef) ? rawRef : undefined,
          taskTitle: rawRef,
        });
        if (!res.matched) {
          throw new BadRequestError(
            `relatedTasks không hợp lệ ("${rawRef}"): ${res.reason}`
          );
        }
        const rid = String(res.item._id);
        if (selfId && rid === selfId) {
          throw new BadRequestError(
            `Task không thể tự liên kết với chính nó trong relatedTasks`
          );
        }
        if (!seen.has(rid)) {
          seen.add(rid);
          out.push(res.item._id as mongoose.Types.ObjectId);
        }
      }
      return out;
    };

    for (const t of payload.tasks ?? []) {
      const isExplicitCreate = t.action === "create";
      const res: ReturnType<typeof resolveTaskByRef<typeof allTasks[number]>> =
        isExplicitCreate
          ? { matched: false, ambiguous: false, reason: "" }
          : resolveTaskByRef(taskById, tasksByNormTitle, {
              taskId: t.taskId,
              taskTitle: t.title,
            });
      const matched = res.matched ? res.item : null;
      const resAmbiguous = !res.matched && res.ambiguous;
      const resReason = !res.matched ? res.reason : "";

      if (t.action === "archive") {
        if (!matched) throw new NotFoundError(resReason || `Không tìm thấy task "${t.title}"`);
        await Task.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: true, archivedAt: new Date() } },
          { session: dbSession }
        );
        archivedTasks++;
        continue;
      }

      if (t.action === "restore") {
        if (!matched) throw new NotFoundError(resReason || `Không tìm thấy task "${t.title}"`);
        await Task.findByIdAndUpdate(
          matched._id,
          { $set: { isArchived: false, archivedAt: null } },
          { session: dbSession }
        );
        restoredTasks++;
        continue;
      }

      let resolvedGroupId: mongoose.Types.ObjectId | null | undefined = undefined;
      if (t.groupName === null) {
        resolvedGroupId = null;
      } else if (t.groupName !== undefined) {
        const grp = await ensureGroup(t.groupName);
        resolvedGroupId = grp._id as mongoose.Types.ObjectId;
      }

      if (isExplicitCreate || (!matched && !t.taskId && !resAmbiguous)) {
        const checkRes = applyStructureChecklistOps([], {
          checklistItems: t.checklistItems,
          checklistUpdates: t.checklistUpdates,
          addChecklistItems: t.addChecklistItems,
          removeChecklistItems: t.removeChecklistItems,
        });

        let customSanitized: Record<string, unknown> = {};
        if (t.customValues && Object.keys(t.customValues).length > 0) {
          const blockedKeys = findProgressOnlyCustomValueKeys(t.customValues);
          if (blockedKeys.length > 0) {
            throw new BadRequestError(
              `Không được ghi thuộc tính tiến độ (${blockedKeys.join(", ")}) trong luồng Thành phần.`
            );
          }
          const cfCheck = validateCustomValues(activeCustomFields, t.customValues);
          if (!cfCheck.valid) {
            throw new BadRequestError(
              `Task "${t.title}" customValues không hợp lệ`,
              cfCheck.errors
            );
          }
          customSanitized = cfCheck.sanitized;
        }

        const relatedIds = resolveRelatedTaskIds(t.relatedTasks) ?? [];
        const [created] = await Task.create(
          [
            {
              workspaceId: list.workspaceId,
              listId: list._id,
              groupId: resolvedGroupId ?? null,
              statusId: defaultStatusId,
              masteryLevel: 0,
              taskType: t.taskType ?? "main",
              title: t.newTitle || t.title,
              description: t.description ?? "",
              knowledge: t.knowledge ?? "",
              practice: t.practice ?? "",
              notes: "",
              dueDate: t.dueDate ?? null,
              startTime: t.startTime ?? null,
              endTime: t.endTime ?? null,
              position: t.position ?? nextTaskPos++,
              relatedTaskIds: relatedIds,
              checklistItems: checkRes.nextItems,
              customValues: customSanitized,
              isArchived: false,
            },
          ],
          { session: dbSession }
        );
        registerTask(created.toObject());
        createdTasks++;
      } else {
        if (!matched) throw new BadRequestError(resReason);
        // STRICT R1 Task patch — ONLY Structure-allowed fields!
        const patch: Record<string, unknown> = {};
        if (t.newTitle) patch.title = t.newTitle;
        if (t.taskType !== undefined) patch.taskType = t.taskType;
        if (resolvedGroupId !== undefined) patch.groupId = resolvedGroupId;
        if (t.position !== undefined) patch.position = t.position;
        if (t.description !== undefined) patch.description = t.description;
        if (t.knowledge !== undefined) patch.knowledge = t.knowledge;
        if (t.practice !== undefined) patch.practice = t.practice;
        if (t.dueDate !== undefined) patch.dueDate = t.dueDate;
        if (t.startTime !== undefined) patch.startTime = t.startTime;
        if (t.endTime !== undefined) patch.endTime = t.endTime;

        const relatedIds = resolveRelatedTaskIds(t.relatedTasks, String(matched._id));
        if (relatedIds !== undefined) patch.relatedTaskIds = relatedIds;

        if (t.customValues && Object.keys(t.customValues).length > 0) {
          const blockedKeys = findProgressOnlyCustomValueKeys(t.customValues);
          if (blockedKeys.length > 0) {
            throw new BadRequestError(
              `Không được ghi thuộc tính tiến độ (${blockedKeys.join(", ")}) trong luồng Thành phần.`
            );
          }
          const cfCheck = validateCustomValues(activeCustomFields, {
            ...(matched.customValues ?? {}),
            ...t.customValues,
          });
          if (!cfCheck.valid) {
            throw new BadRequestError(
              `Task "${matched.title}" customValues không hợp lệ`,
              cfCheck.errors
            );
          }
          patch.customValues = {
            ...(matched.customValues ?? {}),
            ...cfCheck.sanitized,
          };
        }

        if (
          t.checklistItems !== undefined ||
          t.checklistUpdates !== undefined ||
          t.addChecklistItems !== undefined ||
          t.removeChecklistItems !== undefined
        ) {
          const checkRes = applyStructureChecklistOps(
            (matched.checklistItems ?? []).map((ci) => ({
              _id: ci._id,
              title: ci.title,
              isCompleted: ci.isCompleted,
              position: ci.position,
              completedAt: ci.completedAt,
            })),
            {
              checklistItems: t.checklistItems,
              checklistUpdates: t.checklistUpdates,
              addChecklistItems: t.addChecklistItems,
              removeChecklistItems: t.removeChecklistItems,
            }
          );
          patch.checklistItems = checkRes.nextItems;
        }

        if (Object.keys(patch).length > 0) {
          const saved = await Task.findByIdAndUpdate(
            matched._id,
            { $set: patch },
            { returnDocument: "after", session: dbSession }
          ).lean();
          if (saved) {
            if (t.newTitle) removeTaskTitle(String(matched._id), matched.title);
            registerTask(saved);
          }
          updatedTasks++;
        }
      }
    }

    return {
      kind: "structure" as const,
      updatedCount:
        createdGroups +
        updatedGroups +
        archivedGroups +
        restoredGroups +
        createdCustomFields +
        updatedCustomFields +
        archivedCustomFields +
        createdTasks +
        updatedTasks +
        archivedTasks +
        restoredTasks,
      createdGroups,
      updatedGroups,
      archivedGroups,
      restoredGroups,
      createdCustomFields,
      updatedCustomFields,
      archivedCustomFields,
      createdTasks,
      updatedTasks,
      archivedTasks,
      restoredTasks,
    };
  });
}
