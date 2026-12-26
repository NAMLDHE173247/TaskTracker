import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import { List, RecurrenceRule, Task, TaskOccurrence, Workspace } from "@/lib/db/models";
import { DailyDraft } from "@/lib/db/models/DailyDraft";
import { getTodayDateString, shiftDateString } from "@/lib/domain/dates";
import { schedulePeriod } from "@/lib/domain/schedule";
import { layoutTimedEvents } from "@/lib/domain/calendar-layout";
import { runSchedule, scheduleSchema } from "@/lib/services/schedule";
import { getDailyView, getDailySummaries, prepareDailyRange, updateDailyOccurrence } from "@/lib/services/daily";
import { GET, PUT } from "@/app/api/daily/draft/route";
import { signSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

it("renders short adjacent blocks at their real times and only splits overlaps", () => {
  const rows = layoutTimedEvents([
    { startTime: "08:00", endTime: "08:15" },
    { startTime: "08:05", endTime: "09:05" },
    { startTime: "09:05", endTime: "09:20" },
    { startTime: "09:20", endTime: "11:50" },
  ], 80);
  expect(rows.map((r) => r.totalCols)).toEqual([2, 2, 1, 1]);
  expect(rows[2].height).toBe(20);
  expect(rows[2].top + rows[2].height).toBeCloseTo(rows[3].top);
});

it("bounds the calendar week and month across years and leap days", () => {
  expect(schedulePeriod("2026-01-01", "week")).toEqual({ start: "2025-12-28", end: "2026-01-03" });
  expect(schedulePeriod("2024-02-10", "month")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
});

// Only run these write tests against an explicitly supplied local replica set.
describe.skipIf(!process.env.MONGODB_URI?.startsWith("mongodb://127.0.0.1:") ||
  process.env.TASKTRACKER_TEST_DB !== "temporary")("Daily schedule integration", () => {
  const today = getTodayDateString();
  const tomorrow = shiftDateString(today, 1);
  const ws = new mongoose.Types.ObjectId();
  const listId = new mongoose.Types.ObjectId().toString();
  const base = { listId, date: today, scope: "day" as const };
  let taskId: string;

  beforeAll(async () => {
    await connectDB();
    await Workspace.create({ _id: ws, name: listId, slug: listId });
    await List.create({ _id: listId, workspaceId: ws, defaultView: "daily", name: "Daily", slug: listId });
    const task = await Task.create({ workspaceId: ws, listId, taskType: "daily", title: "Original",
      startTime: "08:05", endTime: "09:05", checklistItems: [{ title: "Step" }] });
    taskId = String(task._id);
    await RecurrenceRule.create({ taskId, frequency: "daily", startDate: shiftDateString(today, -50) });
  });
  afterAll(async () => {
    const ids = await Task.find({ listId }).distinct("_id");
    await RecurrenceRule.deleteMany({ taskId: { $in: ids } });
    await TaskOccurrence.deleteMany({ listId });
    await Task.deleteMany({ listId });
    await List.deleteOne({ _id: listId });
    await Workspace.deleteOne({ _id: ws });
    await mongoose.disconnect();
  });

  it("renames the recorded day immediately without losing progress, note or template", async () => {
    const range = await prepareDailyRange(today, tomorrow, { listId });
    const occ = range.days[today].occurrences[0];
    await updateDailyOccurrence(String(occ._id), { isCompleted: true, note: "keep" });
    await runSchedule({ ...base, action: "edit", item: { date: today, taskId, title: "Renamed" } });
    const updated = (await getDailyView(today, { listId })).occurrences[0];
    expect(updated.taskSnapshot.title).toBe("Renamed");
    expect(updated.checks[0].isCompleted).toBe(true);
    expect(updated.note).toBe("keep");
    expect((await getDailySummaries(today, tomorrow, listId))[today]).toEqual({ totalCount: 1, completedCount: 1 });
    expect((await getDailyView(tomorrow, { listId })).plannedTasks[0].title).toBe("Original");
  });

  it("previews without writing, applies a batch once and keeps future changes on the right day", async () => {
    const payload = { ...base, date: tomorrow, scope: "month" as const, items: [
      { taskId, date: tomorrow, title: "Future only" },
      { date: tomorrow, title: "New", startTime: "11:00", endTime: "11:30" },
    ] };
    const preview = await runSchedule({ ...payload, action: "preview" });
    if (!preview.token) throw Error("missing preview");
    expect(await Task.countDocuments({ listId })).toBe(1);
    const apply = { ...payload, action: "apply" as const, token: preview.token };
    await expect(runSchedule(apply)).resolves.toMatchObject({ applied: 2 });
    await expect(runSchedule(apply)).rejects.toThrow(/xem trước/);
    const future = await getDailyView(tomorrow, { listId });
    expect(future.plannedTasks.map((t) => t.title)).toEqual(["Future only", "New"]);
    expect(future.occurrences).toHaveLength(0);
    const next = await prepareDailyRange(tomorrow, shiftDateString(today, 2), { listId, todayOverride: tomorrow });
    expect(next.days[tomorrow].occurrences.map((t) => t.taskSnapshot.title)).toEqual(["Future only", "New"]);
    expect(next.days[shiftDateString(today, 2)].plannedTasks[0].title).toBe("Original");
  });

  it("supports explicit past entries and rejects invalid edits before writing", async () => {
    const date = shiftDateString(today, -8);
    const history = await runSchedule({ ...base, date, action: "read" });
    expect(history.rows).toEqual([]);
    const batch = { ...base, date, scope: "week" as const, items: [{ date, title: "Retro" }] };
    const preview = await runSchedule({ ...batch, action: "preview" });
    if (!preview.token) throw Error("missing preview");
    await runSchedule({ ...batch, action: "apply", token: preview.token });
    const past = await getDailyView(date, { listId });
    expect(past.occurrences[0].taskSnapshot.title).toBe("Retro");
    expect(past.occurrences[0].isManualBackfill).toBe(true);
    await expect(runSchedule({ ...base, action: "preview", items: batch.items })).rejects.toThrow(/ngoài/);
    expect(scheduleSchema.safeParse({ ...base, action: "preview", items: [{ date, title: "Bad", isCompleted: true }] }).success).toBe(false);
  });

  it("edits two days of the same template without sharing notes with AI or replacing other days", async () => {
    const date = schedulePeriod(shiftDateString(today, 10), "week").start;
    const next = shiftDateString(date, 1);
    const week = { ...base, date, scope: "week" as const };
    const items = [
      { date, taskId, title: "Day one", notes: "Private" },
      { date: next, taskId, startTime: "07:45", endTime: "08:00" },
    ];
    const preview = await runSchedule({ ...week, action: "preview", items });
    if (!preview.token) throw Error("missing preview");
    await runSchedule({ ...week, action: "apply", items, token: preview.token });
    const { rows } = await runSchedule({ ...week, action: "read" });
    expect(rows).toHaveLength(7);
    expect(rows?.[0]).toMatchObject({ date, title: "Day one" });
    expect(rows?.[0]).not.toHaveProperty("notes");
    expect(rows?.[1]).toMatchObject({ date: next, title: "Original", startTime: "07:45" });
    expect(rows?.[2]).toMatchObject({ title: "Original", startTime: "08:05" });
    const later = await getDailyView(date, { listId, todayOverride: next });
    expect(later.missedEligibleTasks[0].title).toBe("Day one");
    const stale = await runSchedule({ ...week, action: "preview", items: [{ date, taskId, title: "AI" }] });
    if (!stale.token) throw Error("missing preview");
    await runSchedule({ ...base, date, action: "edit", item: { date, taskId, title: "Manual" } });
    await expect(runSchedule({ ...week, action: "apply", token: stale.token,
      items: [{ date, taskId, title: "AI" }] })).rejects.toThrow(/xem trước/);
    expect((await getDailyView(date, { listId })).plannedTasks[0]).toMatchObject({ title: "Manual", notes: "Private" });
  });

  it("stores drafts by day and rejects stale edits and anonymous requests", async () => {
    const date = "2123-01-02";
    const url = "http://localhost/api/daily/draft?date=" + date;
    expect((await GET(new NextRequest(url))).status).toBe(401);
    process.env.AUTH_SECRET = "temporary-test-secret-for-drafts";
    const headers = { cookie: SESSION_COOKIE_NAME + "=" + await signSessionToken() };
    const save = (revision: number) => PUT(new NextRequest(url, {
      method: "PUT", headers, body: JSON.stringify({ date, content: "Nháp " + revision, revision }),
    }));
    try {
      expect((await save(0)).status).toBe(200);
      expect((await save(0)).status).toBe(409);
      expect((await save(1)).status).toBe(200);
      expect((await save(1)).status).toBe(409);
      expect(await (await GET(new NextRequest(url, { headers }))).json()).toMatchObject({ content: "Nháp 1" });
      expect(await (await GET(new NextRequest(url.replace("01-02", "01-03"), { headers }))).json()).toMatchObject({ content: "" });
    } finally {
      await DailyDraft.deleteOne({ _id: date });
    }
  });
});
