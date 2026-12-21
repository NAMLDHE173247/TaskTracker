import type { GroupDTO, TaskDTO } from "@/types/tracker";

export interface WeekInfo {
  key: string;
  label: string;
  number: number;
}

export interface DayInfo {
  key: string;
  label: string;
  number: number;
}

export interface ProgressWeekScope {
  id: string;
  label: string;
  groupIds: string[];
  groupNames: string[];
  taskIds: string[];
  taskCount: number;
}

export interface ProgressDayScope {
  id: string;
  label: string;
  sublabel: string;
  taskIds: string[];
  taskCount: number;
}

export function extractWeekInfo(groupName: string): WeekInfo | null {
  const match = groupName.match(/(?:tuần|tuan|week)\s*0*(\d+)/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  const isEnglish = /week/i.test(match[0]);
  const label = `${isEnglish ? "Week" : "Tuần"} ${num}`;
  return {
    key: `week-${num}`,
    label,
    number: num,
  };
}

export function extractDayInfo(taskTitle: string): DayInfo | null {
  const match = taskTitle.match(
    /(?:^|[\s\-–:|(\[])(ngày|ngay|day|buổi|buoi)\s*0*(\d+)/i
  );
  if (!match) return null;
  const num = Number(match[2]);
  if (!Number.isFinite(num)) return null;
  const rawUnit = match[1].toLowerCase();
  const unit =
    rawUnit === "buổi" || rawUnit === "buoi"
      ? "Buổi"
      : rawUnit === "day"
        ? "Day"
        : "Ngày";
  const padded = String(num).padStart(2, "0");
  return {
    key: `${unit.toLowerCase()}-${num}`,
    label: `${unit} ${padded}`,
    number: num,
  };
}

function stripWeekPrefix(groupName: string): string {
  const stripped = groupName
    .replace(/^(?:tuần|tuan|week)\s*0*\d+\s*[-–:|/]*\s*/i, "")
    .trim();
  return stripped || groupName;
}

export function buildProgressWeekScopes(
  groups: GroupDTO[],
  tasks: TaskDTO[]
): {
  weeks: ProgressWeekScope[];
  groupScopes: ProgressWeekScope[];
} {
  const activeTasks = tasks.filter((t) => !t.isArchived);
  const weekMap = new Map<
    string,
    {
      number: number;
      label: string;
      groupIds: string[];
      groupNames: string[];
      taskIds: string[];
    }
  >();

  const groupScopes: ProgressWeekScope[] = [];

  for (const g of groups) {
    if (g.isArchived) continue;
    const gTasks = activeTasks.filter((t) => t.groupId === g._id);
    if (gTasks.length === 0) continue;

    groupScopes.push({
      id: `group:${g._id}`,
      label: g.name,
      groupIds: [g._id],
      groupNames: [g.name],
      taskIds: gTasks.map((t) => t._id),
      taskCount: gTasks.length,
    });

    const week = extractWeekInfo(g.name);
    if (week) {
      const existing = weekMap.get(week.key);
      if (existing) {
        existing.groupIds.push(g._id);
        existing.groupNames.push(stripWeekPrefix(g.name));
        existing.taskIds.push(...gTasks.map((t) => t._id));
      } else {
        weekMap.set(week.key, {
          number: week.number,
          label: week.label,
          groupIds: [g._id],
          groupNames: [stripWeekPrefix(g.name)],
          taskIds: gTasks.map((t) => t._id),
        });
      }
    }
  }

  const weeks: ProgressWeekScope[] = Array.from(weekMap.entries())
    .sort((a, b) => a[1].number - b[1].number)
    .map(([key, item]) => ({
      id: `week:${key}`,
      label: item.label,
      groupIds: item.groupIds,
      groupNames: item.groupNames,
      taskIds: item.taskIds,
      taskCount: item.taskIds.length,
    }));

  return { weeks, groupScopes };
}

export function buildProgressDayScopes(
  groups: GroupDTO[],
  tasks: TaskDTO[]
): ProgressDayScope[] {
  const activeTasks = tasks.filter((t) => !t.isArchived);
  const groupMap = new Map(groups.map((g) => [g._id, g]));

  const dayMap = new Map<
    string,
    {
      weekNum: number;
      dayNum: number;
      label: string;
      parts: Set<string>;
      taskIds: string[];
    }
  >();

  for (const t of activeTasks) {
    const day = extractDayInfo(t.title);
    if (!day) continue;

    const grp = t.groupId ? groupMap.get(t.groupId) : undefined;
    const week = grp ? extractWeekInfo(grp.name) : null;

    const scopeKey = week ? `${week.key}::${day.key}` : `all::${day.key}`;
    const label = week ? `${week.label} · ${day.label}` : day.label;
    const partLabel = grp ? stripWeekPrefix(grp.name) : t.title;

    const existing = dayMap.get(scopeKey);
    if (existing) {
      existing.parts.add(partLabel);
      existing.taskIds.push(t._id);
    } else {
      dayMap.set(scopeKey, {
        weekNum: week?.number ?? Number.MAX_SAFE_INTEGER,
        dayNum: day.number,
        label,
        parts: new Set([partLabel]),
        taskIds: [t._id],
      });
    }
  }

  return Array.from(dayMap.entries())
    .sort((a, b) => {
      if (a[1].weekNum !== b[1].weekNum) return a[1].weekNum - b[1].weekNum;
      if (a[1].dayNum !== b[1].dayNum) return a[1].dayNum - b[1].dayNum;
      return a[1].label.localeCompare(b[1].label);
    })
    .map(([key, item]) => ({
      id: `day:${key}`,
      label: item.label,
      sublabel: Array.from(item.parts).join(", "),
      taskIds: item.taskIds,
      taskCount: item.taskIds.length,
    }));
}

export interface ProgressScopeFilter {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  scopeLabel?: string;
}

export function parseProgressScopeParams(
  searchParams: URLSearchParams
): ProgressScopeFilter {
  const taskId = searchParams.get("taskId") || undefined;
  const rawTaskIds = searchParams.get("taskIds");
  const rawGroupIds = searchParams.get("groupIds");
  const scopeLabel =
    searchParams.get("scopeLabel")?.trim().slice(0, 120) || undefined;

  const taskIds = rawTaskIds
    ? rawTaskIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  const groupIds = rawGroupIds
    ? rawGroupIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  return { taskId, taskIds, groupIds, scopeLabel };
}

