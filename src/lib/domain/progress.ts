import type { StatusDTO } from "@/types/tracker";

export interface ChecklistProgress {
  completed: number;
  total: number;
  percent: number;
}

export interface ProgressSegment {
  statusId: string | null;
  name: string;
  color: string;
  category: StatusDTO["category"];
  count: number;
  /** Exact share of active tasks (0-100) for continuous bar widths. */
  widthPercent: number;
}

export interface TasksProgressSummary {
  total: number;
  doneCount: number;
  inProgressCount: number;
  pausedCount: number;
  todoCount: number;
  completionPercent: number;
  /** Share of tasks that are not todo/paused (done + in_progress). */
  activePercent: number;
  segments: ProgressSegment[];
  filledSegments: ProgressSegment[];
  checklist: ChecklistProgress;
}

const CATEGORY_ORDER: Record<StatusDTO["category"], number> = {
  done: 0,
  in_progress: 1,
  paused: 2,
  todo: 3,
};

export function computeChecklistProgress(
  items: Array<{ isCompleted: boolean }> | undefined | null
): ChecklistProgress {
  if (!items || items.length === 0) {
    return { completed: 0, total: 0, percent: 0 };
  }
  const completed = items.filter((item) => item.isCompleted).length;
  const total = items.length;
  const percent = Math.round((completed / total) * 100);
  return { completed, total, percent };
}

export function computeTasksProgress(
  tasks: Array<{
    statusId?: string | null;
    isArchived?: boolean;
    checklistProgress?: { completed: number; total: number };
    checklistItems?: Array<{ isCompleted: boolean }>;
  }>,
  statuses: Array<Pick<StatusDTO, "_id" | "name" | "color" | "category" | "position">>
): TasksProgressSummary {
  const activeTasks = tasks.filter((t) => !t.isArchived);
  const total = activeTasks.length;

  const statusMap = new Map(statuses.map((s) => [s._id, s]));
  const counts = new Map<string, number>();
  let unassignedCount = 0;

  let checklistCompleted = 0;
  let checklistTotal = 0;

  for (const task of activeTasks) {
    if (task.statusId && statusMap.has(task.statusId)) {
      counts.set(task.statusId, (counts.get(task.statusId) ?? 0) + 1);
    } else {
      unassignedCount++;
    }

    if (task.checklistProgress && task.checklistProgress.total > 0) {
      checklistCompleted += task.checklistProgress.completed;
      checklistTotal += task.checklistProgress.total;
    } else if (task.checklistItems && task.checklistItems.length > 0) {
      checklistTotal += task.checklistItems.length;
      checklistCompleted += task.checklistItems.filter((i) => i.isCompleted).length;
    }
  }

  const orderedStatuses = [...statuses].sort((a, b) => {
    const catDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (catDiff !== 0) return catDiff;
    if (a.category === "in_progress") {
      // Put higher-position statuses (e.g. Ôn tập) before earlier ones (e.g. Đang học)
      return b.position - a.position;
    }
    return a.position - b.position;
  });

  const segments: ProgressSegment[] = orderedStatuses.map((s) => {
    const count = counts.get(s._id) ?? 0;
    return {
      statusId: s._id,
      name: s.name,
      color: s.color || "#64748b",
      category: s.category,
      count,
      widthPercent: total > 0 ? (count / total) * 100 : 0,
    };
  });

  if (unassignedCount > 0) {
    segments.push({
      statusId: null,
      name: "Chưa gán trạng thái",
      color: "#94a3b8",
      category: "todo",
      count: unassignedCount,
      widthPercent: total > 0 ? (unassignedCount / total) * 100 : 0,
    });
  }

  let doneCount = 0;
  let inProgressCount = 0;
  let pausedCount = 0;
  let todoCount = 0;

  for (const seg of segments) {
    if (seg.category === "done") doneCount += seg.count;
    else if (seg.category === "in_progress") inProgressCount += seg.count;
    else if (seg.category === "paused") pausedCount += seg.count;
    else todoCount += seg.count;
  }

  const filledSegments = segments.filter(
    (s) => s.count > 0 && s.category !== "todo"
  );

  const completionPercent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const activePercent =
    total > 0 ? Math.round(((doneCount + inProgressCount) / total) * 100) : 0;

  return {
    total,
    doneCount,
    inProgressCount,
    pausedCount,
    todoCount,
    completionPercent,
    activePercent,
    segments,
    filledSegments,
    checklist: {
      completed: checklistCompleted,
      total: checklistTotal,
      percent:
        checklistTotal > 0
          ? Math.round((checklistCompleted / checklistTotal) * 100)
          : 0,
    },
  };
}
