import mongoose, { type ClientSession } from "mongoose";
import { createHash } from "node:crypto";
import { z } from "zod";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import { CustomField, List, RecurrenceRule, Task, TaskOccurrence, Workspace } from "@/lib/db/models";
import { calendarDateSchema, objectIdSchema, timeOfDaySchema } from "@/lib/domain/validation";
import { getTodayDateString, shiftDateString } from "@/lib/domain/dates";
import { doesRuleMatchDate } from "@/lib/domain/recurrence";
import { schedulePeriod, type ScheduleChange, type ScheduleFields } from "@/lib/domain/schedule";
import { BadRequestError, ConflictError, NotFoundError } from "./errors";
import { activeRulesInRange } from "./recurrence-query";

const scopeSchema = z.object({
  listId: objectIdSchema,
  date: calendarDateSchema,
  scope: z.enum(["day", "week", "month"]),
});
const rowSchema = z.object({
  taskId: objectIdSchema.optional(),
  date: calendarDateSchema,
  title: z.string().trim().min(1).max(250).optional(),
  startTime: timeOfDaySchema.nullable().optional(),
  endTime: timeOfDaySchema.nullable().optional(),
  notes: z.string().max(8000).optional(),
}).strict();

export const scheduleSchema = z.discriminatedUnion("action", [
  scopeSchema.extend({ action: z.literal("read") }),
  scopeSchema.extend({ action: z.literal("preview"), items: z.array(rowSchema).min(1).max(1000) }),
  scopeSchema.extend({
    action: z.literal("apply"), items: z.array(rowSchema).min(1).max(1000), token: z.string().length(64),
  }),
  scopeSchema.extend({
    action: z.literal("edit"), scope: z.literal("day"),
    item: rowSchema.extend({ taskId: objectIdSchema }),
  }),
]);

type Request = z.infer<typeof scheduleSchema>;
type Entry = { taskId: string; date: string; fields: ScheduleFields; recorded: boolean };

function fieldsOf(source: ScheduleFields): ScheduleFields {
  return {
    title: source.title,
    startTime: source.startTime ?? null,
    endTime: source.endTime ?? null,
    notes: source.notes ?? "",
  };
}

async function processSchedule(input: Request, session: ClientSession | null) {
  const { date, listId, scope } = input;
  const { start, end } = schedulePeriod(date, scope);
  const today = getTodayDateString();
  const editId = input.action === "edit" ? input.item.taskId : undefined;
  async function loadList() {
    const list = await List.findOne({ _id: listId, isArchived: false })
      .select("name workspaceId").session(session).lean();
    if (!list) throw new NotFoundError("Không tìm thấy danh sách đang hoạt động.");
    const workspace = await Workspace.findOne({ _id: list.workspaceId, isArchived: false })
      .select("name").session(session).lean();
    if (!workspace) throw new NotFoundError("Workspace không còn hoạt động.");
    return { list, workspace };
  }
  async function loadTemplates() {
    const tasks = await Task.find({
      listId, taskType: "daily", isArchived: false, ...(editId && { _id: editId }),
    }).select("title notes startTime endTime position" + (session ? " checklistItems" : ""))
      .session(session).lean();
    const rules = end < today || !tasks.length ? [] : await RecurrenceRule.find({
      taskId: { $in: tasks.map((t) => t._id) }, ...activeRulesInRange(start, end),
    }).session(session).lean();
    return { tasks, rules };
  }
  const loadRecords = () => TaskOccurrence.find({
    listId, occurrenceDate: { $gte: start, $lte: end }, ...(editId && { taskId: editId }),
  }).select("taskId occurrenceDate taskSnapshot").session(session).lean();

  // MongoDB sessions require sequential operations inside a transaction.
  const [{ list, workspace }, { tasks, rules }, records] = session
    ? [await loadList(), await loadTemplates(), await loadRecords()] as const
    : await Promise.all([loadList(), loadTemplates(), loadRecords()]);

  const entries = new Map<string, Entry>();
  const templates = new Map(tasks.map((task) => [String(task._id), task]));
  for (const record of records) {
    const taskId = String(record.taskId);
    if (!templates.has(taskId)) continue;
    entries.set(record.occurrenceDate + taskId, {
      date: record.occurrenceDate, taskId, fields: fieldsOf(record.taskSnapshot), recorded: true,
    });
  }
  // Past days only contain recorded work. Backfill is an explicit user action.
  const dates: string[] = [];
  for (let day = start < today ? today : start; day <= end && dates.length < 31;) {
    dates.push(day);
    if (day === end) break;
    day = shiftDateString(day, 1);
  }
  for (const rule of rules) {
    const taskId = String(rule.taskId);
    const task = templates.get(taskId)!;
    for (const day of dates) {
      if (entries.has(day + taskId) || !doesRuleMatchDate(rule, day)) continue;
      entries.set(day + taskId, {
        date: day, taskId, fields: fieldsOf({ ...task, ...rule.overrides?.[day] }), recorded: false,
      });
    }
  }
  if (input.action === "read") {
    // Private notes and checklist content stay out of the external chat prompt.
    const rows = [...entries.values()].map(({ date, taskId, fields }) => ({
      date, taskId, title: fields.title, startTime: fields.startTime, endTime: fields.endTime,
    }));
    return { rows: rows.sort((a, b) => a.date.localeCompare(b.date) ||
      (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99")) };
  }

  const seen = new Set<string>();
  const identity = (day: string, fields: ScheduleFields) =>
    JSON.stringify([day, fields.title.trim().toLowerCase(), fields.startTime]);
  const existing = new Set([...entries.values()].map((e) => identity(e.date, e.fields)));
  const items = input.action === "edit" ? [input.item] : input.items;
  const changes: ScheduleChange[] = items.map((item, index) => {
    const { date: day, taskId, ...patch } = item;
    const label = "Dòng " + (index + 1) + " · " + day + " — ";
    if (day < start || day > end) throw new BadRequestError(label + "Ngày nằm ngoài phạm vi đã chọn.");
    const entry = taskId ? entries.get(day + taskId) : undefined;
    if (taskId && !entry) throw new BadRequestError(label + "Không tìm thấy công việc trong ngày và danh sách này.");
    if (taskId && seen.has(day + taskId)) throw new BadRequestError(label + "Công việc bị sửa hai lần.");
    if (taskId) seen.add(day + taskId);
    const before = entry?.fields;
    const after = fieldsOf({ title: "", notes: "", startTime: null, endTime: null, ...before, ...patch });
    if (!after.title) throw new BadRequestError(label + "Thiếu tên công việc.");
    if (after.endTime && (!after.startTime || after.endTime <= after.startTime)) {
      throw new BadRequestError(label + "Giờ kết thúc phải sau giờ bắt đầu.");
    }
    const key = identity(day, after);
    const identical = before && JSON.stringify(before) === JSON.stringify(after);
    const skip = before ? identical && (entry.recorded || day > today) : existing.has(key);
    existing.add(key);
    return { date: day, taskId, before, after, action: skip ? "skip" : before ? "update" : "create" };
  });

  const additions = changes.filter((row) => row.action === "create");
  if (additions.length && await CustomField.exists({ listId, isArchived: false, isRequired: true }).session(session)) {
    throw new BadRequestError("Danh sách có trường bắt buộc. Hãy chọn danh sách khác để thêm việc.");
  }
  const token = createHash("sha256").update(JSON.stringify([listId, start, end, today, changes])).digest("hex");
  if (input.action === "preview") return { changes, token };
  if (input.action === "apply" && token !== input.token) {
    throw new ConflictError("Lịch đã thay đổi. Hãy xem trước lại để kiểm tra.");
  }
  if (!session) throw new Error("Missing transaction");

  // Serialize imports that could create identical one-off tasks in the same list.
  if (additions.length) {
    await List.updateOne({ _id: listId }, { $set: { updatedAt: new Date() } }, { session });
  }
  let position = tasks.reduce((n, t) => Math.max(n, t.position + 1), 0);
  const newTasks = additions.map(({ after }) => ({
    _id: new mongoose.Types.ObjectId(), listId: list._id, workspaceId: list.workspaceId,
    taskType: "daily" as const, ...after, position: position++,
  }));
  if (newTasks.length) {
    await Task.insertMany(newTasks, { session });
    await RecurrenceRule.insertMany(newTasks.map((task, i) => ({
      taskId: task._id, frequency: "once", interval: 1, startDate: additions[i].date, isActive: true,
    })), { session });
  }

  const overrides = new Map<string, Record<string, Partial<ScheduleFields>>>();
  let nextNew = 0;
  const writes = [];
  for (const row of changes) {
    if (row.action === "skip") continue;
    const task = row.taskId ? templates.get(row.taskId)! : newTasks[nextNew++];
    if (row.date > today && !entries.get(row.date + row.taskId)?.recorded) {
      if (row.taskId && row.before) {
        const set = overrides.get(row.taskId) ?? {};
        const changesForDate = Object.fromEntries(
          Object.entries(row.after).filter(([key, value]) => task[key as keyof ScheduleFields] !== value)
        );
        set["overrides." + row.date] = changesForDate;
        overrides.set(row.taskId, set);
      }
      continue;
    }
    const filter = { taskId: task._id, occurrenceDate: row.date };
    const checks = "checklistItems" in task ? task.checklistItems.map((c) => ({
      checklistItemId: c._id, title: c.title, position: c.position, isCompleted: false, completedAt: null,
    })) : [];
    const update = {
      $set: {
        "taskSnapshot.title": row.after.title,
        "taskSnapshot.notes": row.after.notes,
        "taskSnapshot.startTime": row.after.startTime,
        "taskSnapshot.endTime": row.after.endTime,
      },
      $setOnInsert: {
        listId: list._id, workspaceId: list.workspaceId, isManualBackfill: row.date < today,
        "taskSnapshot.listName": list.name, "taskSnapshot.workspaceName": workspace.name,
        checks, isCompleted: false, completedAt: null, note: "",
      },
    };
    writes.push({ updateOne: { filter, update, upsert: true } });
  }
  if (writes.length) await TaskOccurrence.bulkWrite(writes, { session });
  if (overrides.size) {
    await RecurrenceRule.bulkWrite([...overrides].map(([taskId, set]) => ({
      updateOne: { filter: { taskId }, update: { $set: set } },
    })), { session });
  }
  return { applied: changes.filter((c) => c.action !== "skip").length };
}

export async function runSchedule(input: Request) {
  await connectDB();
  return input.action === "apply" || input.action === "edit"
    ? withTransaction((session) => processSchedule(input, session))
    : processSchedule(input, null);
}
