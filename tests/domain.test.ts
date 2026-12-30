import { describe, it, expect } from "vitest";
import {
  isValidDateString,
  shiftDateString,
  slugify,
} from "@/lib/domain/dates";
import { doesRuleMatchDate } from "@/lib/domain/recurrence";
import { computeChecklistProgress, computeTasksProgress } from "@/lib/domain/progress";
import { evaluateMasteryPromotion } from "@/lib/domain/mastery";
import { validateCustomValues, type CustomFieldDefinition } from "@/lib/domain/custom-fields";
import { parseTabularInput } from "@/lib/domain/tabular";
import {
  buildProgressDayScopes,
  buildProgressWeekScopes,
  parseProgressScopeParams,
} from "@/lib/domain/progress-scopes";
import type { GroupDTO, TaskDTO } from "@/types/tracker";

describe("Domain helpers", () => {
  it("validates calendar dates strictly including invalid leap/month dates", () => {
    expect(isValidDateString("2026-12-19")).toBe(true);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("not-a-date")).toBe(false);
    expect(shiftDateString("2026-12-19", 1)).toBe("2026-12-20");
  });

  it("slugifies Vietnamese text cleanly", () => {
    expect(slugify("Hàm & Phương thức")).toBe("ham-phuong-thuc");
    expect(slugify("Đọc sách")).toBe("doc-sach");
  });

  it("matches daily, weekly, and once recurrence rules", () => {
    expect(
      doesRuleMatchDate(
        {
          frequency: "daily",
          interval: 2,
          startDate: "2026-12-19",
          isActive: true,
        },
        "2026-12-21"
      )
    ).toBe(true);

    expect(
      doesRuleMatchDate(
        {
          frequency: "daily",
          interval: 2,
          startDate: "2026-12-19",
          isActive: true,
        },
        "2026-12-20"
      )
    ).toBe(false);

    // 2026-12-19 is Saturday (6), 2026-12-21 is Monday (1)
    expect(
      doesRuleMatchDate(
        {
          frequency: "weekly",
          interval: 1,
          daysOfWeek: [1, 3, 5],
          startDate: "2026-12-19",
          isActive: true,
        },
        "2026-12-21"
      )
    ).toBe(true);

    expect(
      doesRuleMatchDate(
        {
          frequency: "once",
          interval: 1,
          startDate: "2026-12-19",
          isActive: true,
        },
        "2026-12-20"
      )
    ).toBe(false);
  });

  it("computes checklist progress accurately", () => {
    expect(computeChecklistProgress([])).toEqual({
      completed: 0,
      total: 0,
      percent: 0,
    });
    expect(
      computeChecklistProgress([
        { isCompleted: true },
        { isCompleted: true },
        { isCompleted: true },
        { isCompleted: false },
        { isCompleted: false },
        { isCompleted: false },
        { isCompleted: false },
      ])
    ).toEqual({ completed: 3, total: 7, percent: 43 });
  });

  it("enforces 2 distinct-date independent sessions (assistanceLevel=none) for mastery >= 3", () => {
    // Same date twice -> NOT eligible
    const sameDate = evaluateMasteryPromotion(3, [
      { sessionDate: "2026-12-19", assistanceLevel: "none" },
      { sessionDate: "2026-12-19", assistanceLevel: "none" },
    ]);
    expect(sameDate.eligible).toBe(false);
    expect(sameDate.independentSessionCount).toBe(1);

    // Hint session + none session -> NOT eligible
    const withHint = evaluateMasteryPromotion(3, [
      { sessionDate: "2026-12-19", assistanceLevel: "hint" },
      { sessionDate: "2026-12-20", assistanceLevel: "none" },
    ]);
    expect(withHint.eligible).toBe(false);

    // Two distinct dates with none -> eligible
    const twoDistinct = evaluateMasteryPromotion(3, [
      { sessionDate: "2026-12-19", assistanceLevel: "none" },
      { sessionDate: "2026-12-21", assistanceLevel: "none" },
    ]);
    expect(twoDistinct.eligible).toBe(true);
    expect(twoDistinct.independentSessionCount).toBe(2);
  });

  it("validates custom field types strictly", () => {
    const fields: CustomFieldDefinition[] = [
      { key: "score", name: "Điểm", type: "number", options: [], isRequired: true },
      {
        key: "repo",
        name: "Link GitHub",
        type: "url",
        options: [],
        isRequired: false,
      },
      {
        key: "topic",
        name: "Chủ đề",
        type: "select",
        options: [{ id: "oop", label: "OOP", color: "#3b82f6" }],
        isRequired: false,
      },
    ];

    const bad = validateCustomValues(fields, {
      score: "abc",
      repo: "not-a-url",
      topic: "unknown",
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBe(3);

    const good = validateCustomValues(
      fields,
      {
        score: "9.5",
        repo: "https://github.com/example/csharp",
        topic: "OOP",
      },
      { enforceRequired: true }
    );
    expect(good.valid).toBe(true);
    expect(good.sanitized).toEqual({
      score: 9.5,
      repo: "https://github.com/example/csharp",
      topic: "oop",
    });
  });

  it("parses Google Sheets TSV paste and quoted CSV with multiline cells", () => {
    const tsv = "Giai đoạn\tNội dung học\tGhi chú\nC# Core\tMethod\t\"Dòng 1\nDòng 2\"";
    const parsed = parseTabularInput(tsv);
    expect(parsed.delimiter).toBe("\t");
    expect(parsed.headers).toEqual(["Giai đoạn", "Nội dung học", "Ghi chú"]);
    expect(parsed.rows).toEqual([
      {
        "Giai đoạn": "C# Core",
        "Nội dung học": "Method",
        "Ghi chú": "Dòng 1\nDòng 2",
      },
    ]);
  });

  it("strips outer markdown code fences from AI-generated TSV output", () => {
    const fenced = [
      "```tsv",
      "STT\tGiai đoạn\tNội dung học",
      "1\tNgữ pháp\tPresent Perfect",
      "```",
    ].join("\n");
    const parsed = parseTabularInput(fenced);
    expect(parsed.delimiter).toBe("\t");
    expect(parsed.headers).toEqual(["STT", "Giai đoạn", "Nội dung học"]);
    expect(parsed.rows).toEqual([
      {
        STT: "1",
        "Giai đoạn": "Ngữ pháp",
        "Nội dung học": "Present Perfect",
      },
    ]);
  });

  it("extracts week and day progress scopes cleanly across multiple groups", () => {
    const makeGroup = (id: string, name: string, position: number): GroupDTO => ({
      _id: id,
      workspaceId: "ws1",
      listId: "list1",
      name,
      description: "",
      color: "#007aff",
      position,
      isArchived: false,
    });
    const makeTask = (id: string, groupId: string, title: string): TaskDTO => ({
      _id: id,
      workspaceId: "ws1",
      listId: "list1",
      groupId,
      statusId: null,
      masteryLevel: 0,
      taskType: "main",
      title,
      description: "",
      knowledge: "",
      practice: "",
      notes: "",
      nextReviewDate: null,
      dueDate: null,
      startTime: null,
      endTime: null,
      position: 0,
      relatedTaskIds: [],
      checklistItems: [],
      checklistProgress: { completed: 0, total: 0, percent: 0 },
      customValues: {},
      isArchived: false,
      updatedAt: "2026-12-22T00:00:00.000Z",
    });

    const groups = [
      makeGroup("g1", "Tuần 1 - Từ vựng", 0),
      makeGroup("g2", "Tuần 1 - Ngữ pháp", 1),
      makeGroup("g3", "Tuần 2 - Từ vựng", 2),
    ];
    const tasks = [
      makeTask("t1", "g1", "Ngày 01 - Giới thiệu bản thân"),
      makeTask("t2", "g1", "Ngày 02 - Hoạt động học tập"),
      makeTask("t3", "g2", "Ngày 01 - Động từ to be"),
      makeTask("t4", "g3", "Ngày 01 - Gia đình & Bạn bè"),
    ];

    const { weeks, groupScopes } = buildProgressWeekScopes(groups, tasks);
    expect(groupScopes).toHaveLength(3);
    expect(weeks).toEqual([
      {
        id: "week:week-1",
        label: "Tuần 1",
        groupIds: ["g1", "g2"],
        groupNames: ["Từ vựng", "Ngữ pháp"],
        taskIds: ["t1", "t2", "t3"],
        taskCount: 3,
      },
      {
        id: "week:week-2",
        label: "Tuần 2",
        groupIds: ["g3"],
        groupNames: ["Từ vựng"],
        taskIds: ["t4"],
        taskCount: 1,
      },
    ]);

    const days = buildProgressDayScopes(groups, tasks);
    expect(days).toEqual([
      {
        id: "day:week-1::ngày-1",
        label: "Tuần 1 · Ngày 01",
        sublabel: "Từ vựng, Ngữ pháp",
        taskIds: ["t1", "t3"],
        taskCount: 2,
      },
      {
        id: "day:week-1::ngày-2",
        label: "Tuần 1 · Ngày 02",
        sublabel: "Từ vựng",
        taskIds: ["t2"],
        taskCount: 1,
      },
      {
        id: "day:week-2::ngày-1",
        label: "Tuần 2 · Ngày 01",
        sublabel: "Từ vựng",
        taskIds: ["t4"],
        taskCount: 1,
      },
    ]);

    const parsedScope = parseProgressScopeParams(
      new URLSearchParams(
        "listId=l1&taskIds=t1, t3&groupIds=g1,g2&scopeLabel=Tu%E1%BA%A7n%201"
      )
    );
    expect(parsedScope).toEqual({
      taskId: undefined,
      taskIds: ["t1", "t3"],
      groupIds: ["g1", "g2"],
      scopeLabel: "Tuần 1",
    });
  });

  it("computes overall and segmented tasks progress while ignoring archived tasks", () => {
    const statuses = [
      { _id: "s-todo", name: "Chưa học", color: "#64748b", category: "todo" as const, position: 0 },
      { _id: "s-doing", name: "Đang học", color: "#3b82f6", category: "in_progress" as const, position: 1 },
      { _id: "s-review", name: "Ôn tập", color: "#f59e0b", category: "in_progress" as const, position: 2 },
      { _id: "s-done", name: "Hoàn thành", color: "#10b981", category: "done" as const, position: 3 },
      { _id: "s-paused", name: "Tạm dừng", color: "#94a3b8", category: "paused" as const, position: 4 },
    ];

    const summary = computeTasksProgress(
      [
        { statusId: "s-done" },
        { statusId: "s-done" },
        { statusId: "s-done" },
        { statusId: "s-review", checklistProgress: { completed: 7, total: 7 } },
        { statusId: "s-review" },
        { statusId: "s-doing" },
        { statusId: "s-doing" },
        { statusId: "s-doing" },
        { statusId: "s-done", isArchived: true },
      ],
      statuses
    );

    expect(summary.total).toBe(8);
    expect(summary.doneCount).toBe(3);
    expect(summary.inProgressCount).toBe(5);
    expect(summary.pausedCount).toBe(0);
    expect(summary.todoCount).toBe(0);
    expect(summary.completionPercent).toBe(38);
    expect(summary.activePercent).toBe(100);
    expect(summary.checklist).toEqual({ completed: 7, total: 7, percent: 100 });
    expect(summary.filledSegments.map((s) => [s.name, s.count])).toEqual([
      ["Hoàn thành", 3],
      ["Ôn tập", 2],
      ["Đang học", 3],
    ]);

    const empty = computeTasksProgress([], statuses);
    expect(empty.total).toBe(0);
    expect(empty.completionPercent).toBe(0);
    expect(empty.filledSegments).toEqual([]);
  });

  it("treats unassigned and unknown statuses as todo in tasks progress", () => {
    const statuses = [
      { _id: "s-done", name: "Hoàn thành", color: "#10b981", category: "done" as const, position: 0 },
    ];
    const summary = computeTasksProgress(
      [
        { statusId: "s-done" },
        { statusId: null },
        { statusId: "missing-id" },
        { statusId: "s-done" },
      ],
      statuses
    );
    expect(summary.total).toBe(4);
    expect(summary.doneCount).toBe(2);
    expect(summary.todoCount).toBe(2);
    expect(summary.completionPercent).toBe(50);
    expect(summary.filledSegments).toHaveLength(1);
    expect(summary.segments.find((s) => s.statusId === null)?.count).toBe(2);
  });
});
