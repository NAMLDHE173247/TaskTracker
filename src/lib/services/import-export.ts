import { DailyDraft } from "@/lib/db/models/DailyDraft";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  ImportJob,
  ImportRow,
  LearningRecord,
  LearningSession,
  List,
  ListView,
  MasteryLevel,
  RecurrenceRule,
  Status,
  Task,
  TaskOccurrence,
  Workspace,
  type IColumnMappingEntry,
} from "@/lib/db/models";
import { isValidDateString, slugify } from "@/lib/domain/dates";
import type { CustomFieldType } from "@/lib/domain/custom-fields";
import { parseTabularInput, serializeCsvRow } from "@/lib/domain/tabular";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

function assertObjectId(id: string, label: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError(`Invalid ${label} ObjectId`);
  }
}

const HEADER_HINTS: Array<{
  pattern: RegExp;
  targetType: "builtin" | "custom_field" | "ignore";
  targetKey: string;
}> = [
  { pattern: /^(stt|position|#)$/i, targetType: "builtin", targetKey: "position" },
  { pattern: /^(giai đoạn|nhóm|group|phase)$/i, targetType: "builtin", targetKey: "group" },
  {
    pattern: /^(nội dung học|tiêu đề|chủ đề|title|task)$/i,
    targetType: "builtin",
    targetKey: "title",
  },
  {
    pattern: /^(kiến thức cần nắm|kiến thức|knowledge)$/i,
    targetType: "builtin",
    targetKey: "knowledge",
  },
  {
    pattern: /^(bài tập thực hành|bài tập|practice)$/i,
    targetType: "builtin",
    targetKey: "practice",
  },
  {
    pattern: /^(mức độ thành thạo|thành thạo|mastery)$/i,
    targetType: "builtin",
    targetKey: "masteryLevel",
  },
  {
    pattern: /^(trạng thái|status)$/i,
    targetType: "builtin",
    targetKey: "status",
  },
  {
    pattern: /^(ghi chú|ghi chú \/ link code|notes?)$/i,
    targetType: "builtin",
    targetKey: "notes",
  },
  {
    pattern: /^(ngày ôn tiếp theo|next review|nextreviewdate)$/i,
    targetType: "builtin",
    targetKey: "nextReviewDate",
  },
];

export function suggestColumnMapping(
  headers: string[],
  existingCustomFields: Array<{ key: string; name: string }>
): IColumnMappingEntry[] {
  const fieldByName = new Map(
    existingCustomFields.map((f) => [f.name.trim().toLowerCase(), f.key])
  );

  return headers.map((header) => {
    const clean = header.trim();
    for (const hint of HEADER_HINTS) {
      if (hint.pattern.test(clean)) {
        return {
          sourceHeader: header,
          targetType: hint.targetType,
          targetKey: hint.targetKey,
        };
      }
    }

    const cfKey = fieldByName.get(clean.toLowerCase());
    if (cfKey) {
      return {
        sourceHeader: header,
        targetType: "custom_field",
        targetKey: cfKey,
      };
    }

    // Default unmapped columns to a custom field suggestion (or ignore if empty)
    return {
      sourceHeader: header,
      targetType: "custom_field",
      targetKey: slugify(clean).replace(/-/g, "_"),
      newFieldType: "text",
    };
  });
}

function parseMasteryNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const match = raw.match(/[0-4]/);
  return match ? Number(match[0]) : 0;
}

export async function previewImport(input: {
  listId: string;
  sourceType: "paste" | "csv" | "tsv";
  rawText: string;
  fileName?: string;
  columnMapping?: IColumnMappingEntry[];
}) {
  assertObjectId(input.listId, "listId");
  await connectDB();

  const list = await List.findById(input.listId).lean();
  if (!list || list.isArchived) {
    throw new NotFoundError("List not found or archived");
  }

  const parsed = parseTabularInput(
    input.rawText,
    input.sourceType === "csv" ? "," : input.sourceType === "tsv" ? "\t" : undefined
  );
  if (parsed.headers.length === 0 || parsed.rows.length === 0) {
    throw new BadRequestError(
      "Không tìm thấy dữ liệu bảng hợp lệ (cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu)"
    );
  }

  const [existingFields, existingTasks] = await Promise.all([
    CustomField.find({ listId: list._id, isArchived: false }).lean(),
    Task.find({ listId: list._id, isArchived: false })
      .select("title")
      .lean(),
  ]);

  const existingTitleSet = new Set(
    existingTasks.map((t) => t.title.trim().toLowerCase())
  );

  const mapping =
    input.columnMapping && input.columnMapping.length > 0
      ? input.columnMapping
      : suggestColumnMapping(parsed.headers, existingFields);

  const titleCol = mapping.find(
    (m) => m.targetType === "builtin" && m.targetKey === "title"
  );

  const seenInFile = new Set<string>();
  const previewRows = parsed.rows.map((rawRow, idx) => {
    const rawTitle = titleCol ? (rawRow[titleCol.sourceHeader] ?? "").trim() : "";
    let action: "insert" | "skip_duplicate" | "error" = "insert";
    let errorMessage = "";

    if (!titleCol) {
      action = "error";
      errorMessage = "Chưa ghép cột Tiêu đề (title)";
    } else if (!rawTitle) {
      action = "error";
      errorMessage = "Thiếu tiêu đề task";
    } else {
      const key = rawTitle.toLowerCase();
      if (existingTitleSet.has(key) || seenInFile.has(key)) {
        action = "skip_duplicate";
      } else {
        seenInFile.add(key);
      }
    }

    return {
      rowIndex: idx,
      rawData: rawRow,
      action,
      errorMessage,
    };
  });

  const job = await ImportJob.create({
    workspaceId: list.workspaceId,
    listId: list._id,
    sourceType: input.sourceType,
    fileName: input.fileName ?? "",
    status: "preview",
    columnMapping: mapping,
    totalRows: previewRows.length,
    importedCount: 0,
    skippedDuplicateCount: previewRows.filter((r) => r.action === "skip_duplicate")
      .length,
    errorCount: previewRows.filter((r) => r.action === "error").length,
  });

  await ImportRow.insertMany(
    previewRows.map((r) => ({
      jobId: job._id,
      rowIndex: r.rowIndex,
      rawData: r.rawData,
      normalizedData: {},
      action: r.action,
      errorMessage: r.errorMessage,
      createdTaskId: null,
    }))
  );

  return {
    job: job.toObject(),
    headers: parsed.headers,
    suggestedMapping: mapping,
    rows: previewRows,
  };
}

export async function commitImport(input: {
  jobId: string;
  columnMapping?: IColumnMappingEntry[];
  duplicatePolicy?: "skip" | "allow_duplicate";
}) {
  assertObjectId(input.jobId, "jobId");
  await connectDB();

  const job = await ImportJob.findById(input.jobId).lean();
  if (!job) throw new NotFoundError("Import job not found");
  if (job.status === "completed") {
    throw new BadRequestError("Import job has already been committed");
  }

  const mapping = input.columnMapping ?? job.columnMapping;
  const titleMapping = mapping.find(
    (m) => m.targetType === "builtin" && m.targetKey === "title"
  );
  if (!titleMapping) {
    throw new BadRequestError("Cần ghép ít nhất 1 cột vào Trường Tiêu đề (title)");
  }

  const rows = await ImportRow.find({ jobId: job._id })
    .sort({ rowIndex: 1 })
    .lean();

  return withTransaction(async (session) => {
    // 1. Ensure custom fields exist for any custom_field mapping
    const existingFields = await CustomField.find({
      listId: job.listId,
      isArchived: false,
    })
      .session(session)
      .lean();
    const fieldByKey = new Map(existingFields.map((f) => [f.key, f]));

    const views = await ListView.find({
      listId: job.listId,
      isArchived: false,
    }).session(session);

    for (const m of mapping) {
      if (m.targetType === "custom_field" && m.targetKey) {
        const key = slugify(m.targetKey).replace(/-/g, "_");
        if (!fieldByKey.has(key)) {
          const [createdField] = await CustomField.create(
            [
              {
                listId: job.listId,
                key,
                name: m.sourceHeader,
                type: (m.newFieldType || "text") as CustomFieldType,
                options: [],
                position: fieldByKey.size,
                isRequired: false,
                isArchived: false,
              },
            ],
            { session }
          );
          fieldByKey.set(key, createdField.toObject());
          for (const v of views) {
            const colKey = `cf:${key}`;
            if (!v.columns.some((c) => c.fieldKey === colKey)) {
              v.columns.push({
                fieldKey: colKey,
                visible: v.isDefault,
                position: v.columns.length,
                width: 170,
              });
              await v.save({ session });
            }
          }
        }
      }
    }

    // 2. Preload statuses, groups, and existing titles
    const [statuses, groups, existingTasks] = await Promise.all([
      Status.find({ workspaceId: job.workspaceId, isArchived: false })
        .session(session)
        .lean(),
      Group.find({ listId: job.listId, isArchived: false })
        .session(session)
        .lean(),
      Task.find({ listId: job.listId, isArchived: false })
        .select("title")
        .session(session)
        .lean(),
    ]);

    const defaultStatus =
      statuses.find((s) => s.isDefault) || statuses[0] || null;
    const statusByName = new Map(
      statuses.map((s) => [s.name.trim().toLowerCase(), s._id])
    );
    const groupByName = new Map(
      groups.map((g) => [g.name.trim().toLowerCase(), g._id])
    );
    const existingTitleSet = new Set(
      existingTasks.map((t) => t.title.trim().toLowerCase())
    );

    let importedCount = 0;
    let skippedDuplicateCount = 0;
    let errorCount = 0;
    let basePosition = existingTasks.length;

    for (const row of rows) {
      const raw = row.rawData as Record<string, string>;
      const title = (raw[titleMapping.sourceHeader] ?? "").trim();

      if (!title) {
        errorCount++;
        await ImportRow.updateOne(
          { _id: row._id },
          { $set: { action: "error", errorMessage: "Thiếu tiêu đề task" } },
          { session }
        );
        continue;
      }

      const normalizedTitleKey = title.toLowerCase();
      if (
        input.duplicatePolicy !== "allow_duplicate" &&
        existingTitleSet.has(normalizedTitleKey)
      ) {
        skippedDuplicateCount++;
        await ImportRow.updateOne(
          { _id: row._id },
          { $set: { action: "skip_duplicate", errorMessage: "" } },
          { session }
        );
        continue;
      }

      let groupId = null;
      let statusId = defaultStatus?._id ?? null;
      let masteryLevel = 0;
      let knowledge = "";
      let practice = "";
      let notes = "";
      let nextReviewDate: string | null = null;
      let position = basePosition;
      const customValues: Record<string, unknown> = {};

      for (const m of mapping) {
        if (m.targetType === "ignore") continue;
        const val = (raw[m.sourceHeader] ?? "").trim();
        if (!val) continue;

        if (m.targetType === "builtin") {
          switch (m.targetKey) {
            case "position": {
              const num = Number(val);
              if (Number.isFinite(num)) position = Math.max(0, Math.floor(num));
              break;
            }
            case "group": {
              const gKey = val.toLowerCase();
              let gid = groupByName.get(gKey);
              if (!gid) {
                const [newGroup] = await Group.create(
                  [
                    {
                      workspaceId: job.workspaceId,
                      listId: job.listId,
                      name: val,
                      position: groupByName.size,
                    },
                  ],
                  { session }
                );
                gid = newGroup._id;
                groupByName.set(gKey, gid);
              }
              groupId = gid;
              break;
            }
            case "status": {
              const matched = statusByName.get(val.toLowerCase());
              if (matched) statusId = matched;
              break;
            }
            case "masteryLevel": {
              // Never auto-promote beyond explicit 0-4 value; if undated/ambiguous keep 0
              masteryLevel = parseMasteryNumber(val);
              break;
            }
            case "knowledge":
              knowledge = val;
              break;
            case "practice":
              practice = val;
              break;
            case "notes":
              notes = val;
              break;
            case "nextReviewDate": {
              if (isValidDateString(val)) {
                nextReviewDate = val;
              }
              break;
            }
          }
        } else if (m.targetType === "custom_field") {
          const cfKey = slugify(m.targetKey).replace(/-/g, "_");
          const fieldDef = fieldByKey.get(cfKey);
          if (fieldDef) {
            if (fieldDef.type === "number") {
              const n = Number(val);
              if (Number.isFinite(n)) customValues[cfKey] = n;
            } else if (fieldDef.type === "checkbox") {
              customValues[cfKey] = ["true", "1", "yes", "x"].includes(
                val.toLowerCase()
              );
            } else {
              customValues[cfKey] = val;
            }
          }
        }
      }

      const [createdTask] = await Task.create(
        [
          {
            workspaceId: job.workspaceId,
            listId: job.listId,
            groupId,
            statusId,
            masteryLevel,
            taskType: "main",
            title,
            knowledge,
            practice,
            notes,
            nextReviewDate,
            position,
            customValues,
            isArchived: false,
          },
        ],
        { session }
      );

      existingTitleSet.add(normalizedTitleKey);
      basePosition++;
      importedCount++;

      await ImportRow.updateOne(
        { _id: row._id },
        {
          $set: {
            action: "insert",
            createdTaskId: createdTask._id,
            normalizedData: { title, groupId, statusId, masteryLevel, customValues },
          },
        },
        { session }
      );
    }

    const updatedJob = await ImportJob.findByIdAndUpdate(
      job._id,
      {
        $set: {
          status: "completed",
          columnMapping: mapping,
          importedCount,
          skippedDuplicateCount,
          errorCount,
        },
      },
      { returnDocument: "after", session }
    ).lean();

    return updatedJob!;
  });
}

export async function listImportJobs(listId: string) {
  assertObjectId(listId, "listId");
  await connectDB();
  return ImportJob.find({ listId }).sort({ createdAt: -1 }).limit(20).lean();
}

export async function exportFullJson() {
  await connectDB();
  const [
    workspaces,
    lists,
    groups,
    statuses,
    masteryLevels,
    customFields,
    listViews,
    tasks,
    recurrenceRules,
    taskOccurrences,
    dailyDrafts,
    learningSessions,
    learningRecords,
  ] = await Promise.all([
    Workspace.find().select("-__v").lean(),
    List.find().select("-__v").lean(),
    Group.find().select("-__v").lean(),
    Status.find().select("-__v").lean(),
    MasteryLevel.find().select("-__v").lean(),
    CustomField.find().select("-__v").lean(),
    ListView.find().select("-__v").lean(),
    Task.find().select("-__v").lean(),
    RecurrenceRule.find().select("-__v").lean(),
    TaskOccurrence.find().select("-__v").lean(),
    DailyDraft.find().lean(),
    LearningSession.find().select("-__v").lean(),
    LearningRecord.find().select("-__v").lean(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    version: "v1",
    data: {
      workspaces,
      lists,
      groups,
      statuses,
      masteryLevels,
      customFields,
      listViews,
      tasks,
      recurrenceRules,
      taskOccurrences,
      dailyDrafts,
      learningSessions,
      learningRecords,
    },
  };
}

export async function exportListCsv(listId: string) {
  assertObjectId(listId, "listId");
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const [groups, statuses, customFields, tasks] = await Promise.all([
    Group.find({ listId }).lean(),
    Status.find({ workspaceId: list.workspaceId }).lean(),
    CustomField.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
    Task.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
  ]);

  const groupMap = new Map(groups.map((g) => [String(g._id), g.name]));
  const statusMap = new Map(statuses.map((s) => [String(s._id), s.name]));

  const headers = [
    "STT",
    "Giai đoạn",
    "Nội dung học",
    "Kiến thức cần nắm",
    "Bài tập thực hành",
    "Mức độ thành thạo",
    "Trạng thái",
    "Checklist",
    "Ghi chú",
    "Ngày ôn tiếp theo",
    ...customFields.map((cf) => cf.name),
  ];

  const lines = [serializeCsvRow(headers)];
  tasks.forEach((t, idx) => {
    const done = t.checklistItems.filter((c) => c.isCompleted).length;
    const total = t.checklistItems.length;
    const cfCells = customFields.map((cf) => {
      const val = (t.customValues ?? {})[cf.key];
      return Array.isArray(val)
        ? val.join("; ")
        : typeof val === "object" && val !== null
          ? JSON.stringify(val)
          : (val as string | number | boolean | null | undefined) ?? "";
    });
    lines.push(
      serializeCsvRow([
        idx + 1,
        t.groupId ? groupMap.get(String(t.groupId)) ?? "" : "",
        t.title,
        t.knowledge,
        t.practice,
        `Mức ${t.masteryLevel}`,
        t.statusId ? statusMap.get(String(t.statusId)) ?? "" : "",
        total > 0 ? `${done}/${total}` : "",
        t.notes,
        t.nextReviewDate ?? "",
        ...cfCells,
      ])
    );
  });

  return {
    fileName: `${list.slug || "list"}.csv`,
    csv: "\uFEFF" + lines.join("\r\n"),
  };
}

export interface ExportProgressOptions {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  scopeLabel?: string;
}

export async function exportListProgressReport(
  listId: string,
  taskIdOrOptions?: string | ExportProgressOptions
) {
  const options: ExportProgressOptions =
    typeof taskIdOrOptions === "string"
      ? { taskId: taskIdOrOptions }
      : taskIdOrOptions ?? {};

  assertObjectId(listId, "listId");
  if (options.taskId) assertObjectId(options.taskId, "taskId");
  for (const tid of options.taskIds ?? []) {
    assertObjectId(tid, "taskIds");
  }
  for (const gid of options.groupIds ?? []) {
    assertObjectId(gid, "groupIds");
  }
  await connectDB();

  const list = await List.findById(listId).lean();
  if (!list) throw new NotFoundError("List not found");

  const taskQuery: Record<string, unknown> = { listId, isArchived: false };
  if (options.taskId) {
    taskQuery._id = options.taskId;
  } else if (options.taskIds && options.taskIds.length > 0) {
    taskQuery._id = { $in: options.taskIds };
  }
  if (options.groupIds && options.groupIds.length > 0) {
    taskQuery.groupId = { $in: options.groupIds };
  }

  const [workspace, groups, statuses, masteryLevels, customFields, tasks] =
    await Promise.all([
      Workspace.findById(list.workspaceId).lean(),
      Group.find({ listId, isArchived: false }).sort({ position: 1 }).lean(),
      Status.find({ workspaceId: list.workspaceId, isArchived: false }).lean(),
      MasteryLevel.find().sort({ level: 1 }).lean(),
      CustomField.find({ listId, isArchived: false })
        .sort({ position: 1 })
        .lean(),
      Task.find(taskQuery).sort({ position: 1, createdAt: 1 }).lean(),
    ]);

  const taskIds = tasks.map((t) => t._id);
  const records =
    taskIds.length > 0
      ? await LearningRecord.find({
          taskId: { $in: taskIds },
          isArchived: false,
        })
          .sort({ createdAt: 1 })
          .lean()
      : [];

  const sessionIds = Array.from(
    new Set(records.map((r) => String(r.sessionId)))
  );
  const sessions =
    sessionIds.length > 0
      ? await LearningSession.find({ _id: { $in: sessionIds }, isArchived: false })
          .sort({ sessionDate: 1, createdAt: 1 })
          .lean()
      : [];

  const statusMap = new Map(statuses.map((s) => [String(s._id), s.name]));
  const groupMap = new Map(groups.map((g) => [String(g._id), g]));
  const masteryMap = new Map(masteryLevels.map((m) => [m.level, m.name]));
  const sessionMap = new Map(sessions.map((s) => [String(s._id), s]));

  const recordsByTask = new Map<string, typeof records>();
  for (const r of records) {
    const k = String(r.taskId);
    const arr = recordsByTask.get(k) ?? [];
    arr.push(r);
    recordsByTask.set(k, arr);
  }

  const totalCheckItems = tasks.reduce(
    (sum, t) => sum + t.checklistItems.length,
    0
  );
  const doneCheckItems = tasks.reduce(
    (sum, t) => sum + t.checklistItems.filter((c) => c.isCompleted).length,
    0
  );

  const scopeSuffix = options.scopeLabel ? ` — ${options.scopeLabel}` : "";
  const lines: string[] = [
    `# BẢNG TIẾN ĐỘ & NHẬT KÝ HỌC TẬP: ${workspace?.name || "Workspace"} / ${list.name}${scopeSuffix}`,
    `Ngày xuất: ${new Date().toISOString().slice(0, 10)}`,
    `Số nội dung: ${tasks.length} | Tổng checklist: ${doneCheckItems}/${totalCheckItems} | Tổng buổi học liên quan: ${sessions.length} | Tổng bản ghi học tập: ${records.length}`,
    "",
  ];

  if (sessions.length > 0) {
    lines.push(`## TỔNG HỢP CÁC BUỔI HỌC (LEARNING SESSIONS)`);
    lines.push("");
    for (const s of sessions) {
      lines.push(`- **${s.sessionDate} — ${s.title}**${s.durationMinutes ? ` (${s.durationMinutes} phút)` : ""}`);
      if (s.effortScore !== null || s.resultScore !== null) {
        lines.push(`  - Điểm số: Nỗ lực ${s.effortScore ?? "—"}/10 | Kết quả ${s.resultScore ?? "—"}/10 | Nguy cơ quên: ${s.forgettingRisk}`);
      }
      if (s.forgettingReason) lines.push(`  - Lý do nguy cơ quên: ${s.forgettingReason}`);
      if (s.summary) lines.push(`  - Tóm tắt: ${s.summary}`);
      if (s.strengths) lines.push(`  - Điểm mạnh: ${s.strengths}`);
      if (s.weaknesses) lines.push(`  - Điểm yếu: ${s.weaknesses}`);
      if (s.homework) lines.push(`  - Bài về nhà: ${s.homework}`);
      if (s.nextSessionPlan) lines.push(`  - Kế hoạch buổi sau: ${s.nextSessionPlan}`);
    }
    lines.push("");
  }

  const sections: Array<{ title: string; items: typeof tasks }> = [
    ...groups.map((g) => ({
      title: g.name,
      items: tasks.filter((t) => String(t.groupId) === String(g._id)),
    })),
    {
      title: "Chưa phân nhóm",
      items: tasks.filter(
        (t) => !t.groupId || !groupMap.has(String(t.groupId))
      ),
    },
  ].filter((sec) => sec.items.length > 0);

  let index = 1;
  for (const sec of sections) {
    lines.push(`## Nhóm: ${sec.title} (${sec.items.length})`);
    lines.push("");

    for (const t of sec.items) {
      const statusName = t.statusId
        ? statusMap.get(String(t.statusId)) ?? "—"
        : "—";
      const masteryName =
        masteryMap.get(t.masteryLevel) ?? `Mức ${t.masteryLevel}`;
      const done = t.checklistItems.filter((c) => c.isCompleted).length;
      const total = t.checklistItems.length;

      lines.push(`### ${index}. ${t.title} (taskId: ${t._id})`);
      lines.push(`- **Trạng thái:** ${statusName}`);
      lines.push(`- **Mức độ thành thạo:** ${masteryName}`);
      if (t.nextReviewDate) {
        lines.push(`- **Ngày ôn tiếp theo:** ${t.nextReviewDate}`);
      }
      if (t.knowledge) {
        lines.push(`- **Kiến thức cần nắm:** ${t.knowledge}`);
      }
      if (t.practice) {
        lines.push(`- **Bài tập thực hành:** ${t.practice}`);
      }
      if (t.notes) {
        lines.push(`- **Ghi chú chung:** ${t.notes}`);
      }

      if (customFields.length > 0) {
        const cfLines: string[] = [];
        for (const cf of customFields) {
          const val = (t.customValues ?? {})[cf.key];
          if (val !== undefined && val !== null && val !== "") {
            const display = Array.isArray(val) ? val.join(", ") : String(val);
            cfLines.push(`${cf.name}: ${display}`);
          }
        }
        if (cfLines.length > 0) {
          lines.push(`- **Thuộc tính riêng:** ${cfLines.join(" | ")}`);
        }
      }

      if (total > 0) {
        lines.push(`- **Checklist (${done}/${total}):**`);
        for (const item of t.checklistItems) {
          lines.push(
            `  - [${item.isCompleted ? "x" : " "}] ${item.title}`
          );
        }
      }

      const taskRecords = (recordsByTask.get(String(t._id)) ?? []).sort((a, b) => {
        const da = sessionMap.get(String(a.sessionId))?.sessionDate ?? "";
        const db = sessionMap.get(String(b.sessionId))?.sessionDate ?? "";
        return da.localeCompare(db);
      });

      if (taskRecords.length > 0) {
        lines.push(`- **Toàn bộ nhật ký các buổi học (${taskRecords.length} buổi):**`);
        for (const rec of taskRecords) {
          const s = sessionMap.get(String(rec.sessionId));
          lines.push(
            `  - **[${s?.sessionDate || rec.createdAt.toISOString().slice(0, 10)}] ${s?.title || "Buổi học"}** (Gợi ý: ${rec.assistanceLevel}, Thành thạo: Mức ${rec.masteryBefore}→${rec.masteryAfter})`
          );
          if (rec.activities) lines.push(`    - Đã làm: ${rec.activities}`);
          if (rec.results) lines.push(`    - Kết quả: ${rec.results}`);
          if (rec.mistakes) lines.push(`    - Lỗi sai: ${rec.mistakes}`);
          if (rec.assessment) lines.push(`    - Đánh giá: ${rec.assessment}`);
          if (rec.reviewPoints) lines.push(`    - Cần ôn tiếp: ${rec.reviewPoints}`);
          if (rec.masteryEvidence) lines.push(`    - Bằng chứng: ${rec.masteryEvidence}`);
          if (rec.nextReviewDate) lines.push(`    - Ngày ôn đề xuất: ${rec.nextReviewDate}`);
          if (rec.exercises?.length) {
            for (const ex of rec.exercises) {
              lines.push(
                `    - Bài tập "${ex.title}": ${ex.result || "Đã làm"}${ex.score !== null ? ` (${ex.score}đ)` : ""}`
              );
              if (ex.code) {
                lines.push(`      Code: \`${ex.code.replace(/\r?\n/g, " | ")}\``);
              }
            }
          }
          if (rec.questions?.length) {
            for (const q of rec.questions) {
              lines.push(
                `    - Vấn đáp "${q.question}" → Trả lời: "${q.userAnswer || ""}" | Đáp án/Nhận xét: ${q.feedback || q.expectedAnswer || q.result || ""}`
              );
            }
          }
        }
      }

      lines.push("");
      index++;
    }
  }

  return {
    listName: list.name,
    workspaceName: workspace?.name || "Workspace",
    taskCount: tasks.length,
    markdown: lines.join("\n"),
  };
}
