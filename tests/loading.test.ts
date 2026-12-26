import { beforeEach, describe, expect, it, vi } from "vitest";
import { Task, TaskOccurrence, RecurrenceRule, LearningRecord, LearningSession } from "@/lib/db/models";
import { getDailyRangeView, prepareDailyRange } from "@/lib/services/daily";
import { getTaskDetailBundle } from "@/lib/services/learning";

vi.mock("@/lib/db/mongoose", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/db/models", () => ({
  Task: { find: vi.fn(), findById: vi.fn() },
  TaskOccurrence: { find: vi.fn(), bulkWrite: vi.fn() },
  RecurrenceRule: { find: vi.fn() },
  LearningRecord: { find: vi.fn() },
  LearningSession: { find: vi.fn() },
  Workspace: { find: () => query([{ _id: "ws", name: "Workspace" }]) },
  List: { find: () => query([{ _id: listId, name: "Daily" }]) },
  Group: { find: () => query([]) },
  Status: { find: () => query([]) },
  CustomField: { find: () => query([]) },
}));

function query(result: unknown) {
  return {
    select() { return this; },
    sort() { return this; },
    lean: async () => result,
  };
}

const listId = "a".repeat(24);
const today = "2026-12-20";
const options = { listId, todayOverride: today };
const task = {
  _id: "b".repeat(24), listId, workspaceId: "c".repeat(24), title: "Practice",
  checklistItems: [{ _id: "step", title: "Review", isCompleted: true }],
  relatedTaskIds: [], isArchived: false,
};
const occurrence = {
  _id: "occ", taskId: task._id, occurrenceDate: today, listId,
  taskSnapshot: { title: "Original title" }, isCompleted: true,
};

describe("Calendar and detail query reuse", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(Task.find).mockReturnValue(query([task]) as never);
    vi.mocked(RecurrenceRule.find).mockReturnValue(query([{
      taskId: task._id, frequency: "daily", isActive: true, interval: 1, startDate: "2026-12-01",
    }]) as never);
    vi.mocked(TaskOccurrence.find).mockImplementation(() => query([]) as never);
  });

  it("keeps GET read-only and never materializes a future range", async () => {
    const view = await getDailyRangeView(today, today, options);
    expect(view.days[today].pendingTaskIds).toEqual([task._id]);
    await prepareDailyRange("2026-12-21", "2026-12-24", options);
    expect(TaskOccurrence.bulkWrite).not.toHaveBeenCalled();
  });

  it("only inserts missing tasks for today and uses the persisted snapshot", async () => {
    vi.mocked(TaskOccurrence.find)
      .mockReturnValueOnce(query([]) as never)
      .mockReturnValueOnce(query([occurrence]) as never);
    const view = await prepareDailyRange("2026-12-19", "2026-12-21", options);
    expect(TaskOccurrence.find).toHaveBeenCalledWith(expect.objectContaining({ listId }));
    expect(TaskOccurrence.bulkWrite).toHaveBeenCalledExactlyOnceWith([
      { updateOne: expect.objectContaining({
        filter: { taskId: task._id, occurrenceDate: today },
        update: { $setOnInsert: expect.objectContaining({ listId, isCompleted: false }) },
        upsert: true,
      }) },
    ], { ordered: false });
    expect(view.days[today].summary).toEqual({ completedCount: 1, totalCount: 1 });
    expect(view.days[today].occurrences[0].taskSnapshot.title).toBe("Original title");
    expect(view.days["2026-12-19"].missedEligibleTasks).toHaveLength(1);
    expect(view.days["2026-12-21"].plannedTasks[0].listName).toBe("Daily");
    expect(Task.find).toHaveBeenCalledTimes(1);
    expect(RecurrenceRule.find).toHaveBeenCalledTimes(1);
  });

  it("loads an existing day with one read per collection and no writes", async () => {
    vi.mocked(TaskOccurrence.find).mockReturnValue(query([occurrence]) as never);
    const view = await prepareDailyRange(today, today, options);
    expect(view.days[today].pendingTaskIds).toEqual([]);
    expect(TaskOccurrence.bulkWrite).not.toHaveBeenCalled();
    expect(TaskOccurrence.find).toHaveBeenCalledTimes(1);
    expect(Task.find).toHaveBeenCalledTimes(1);
    expect(RecurrenceRule.find).toHaveBeenCalledTimes(1);
  });

  it("computes eligibility from the same history, excluding archived sessions", async () => {
    vi.mocked(Task.findById).mockReturnValue(query(task) as never);
    vi.mocked(LearningRecord.find).mockReturnValue(query([
      { sessionId: "one", assistanceLevel: "none" },
      { sessionId: "two", assistanceLevel: "none" },
    ]) as never);
    vi.mocked(LearningSession.find).mockReturnValue(query([
      { _id: "one", sessionDate: today, isArchived: false },
      { _id: "two", sessionDate: "2026-12-19", isArchived: true },
    ]) as never);
    const bundle = await getTaskDetailBundle(task._id);
    expect(bundle.task.checklistProgress.percent).toBe(100);
    expect(bundle.history.records).toHaveLength(2);
    expect(bundle.history.masteryEligibility.distinctDates).toEqual([today]);
    expect(LearningRecord.find).toHaveBeenCalledTimes(1);
    expect(LearningSession.find).toHaveBeenCalledTimes(1);
  });
});
