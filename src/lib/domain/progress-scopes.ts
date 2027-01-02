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
  key: string;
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

export interface ChecklistScopeItem {
  id: string;
  taskId: string;
  taskTitle: string;
  groupId: string | null;
  taskType: "main" | "daily";
  title: string;
  isCompleted: boolean;
  tag: string | null;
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

export function extractChecklistTag(title: string): string | null {
  const m = title.trim().match(/^\[([^\]]+)\]/);
  return m ? m[1].trim() : null;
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

    groupScopes.push({
      id: `group:${g._id}`,
      key: g._id,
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
      key,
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

export function buildChecklistScopeOptions(
  tasks: TaskDTO[],
  filter?: {
    taskIds?: string[];
    groupIds?: string[];
    onlyIncomplete?: boolean;
  }
): ChecklistScopeItem[] {
  const taskIdSet =
    filter?.taskIds && filter.taskIds.length > 0
      ? new Set(filter.taskIds)
      : null;
  const groupIdSet =
    filter?.groupIds && filter.groupIds.length > 0
      ? new Set(filter.groupIds)
      : null;

  const out: ChecklistScopeItem[] = [];
  for (const t of tasks) {
    if (t.isArchived) continue;
    if (taskIdSet && !taskIdSet.has(t._id)) continue;
    if (groupIdSet && (!t.groupId || !groupIdSet.has(t.groupId))) continue;
    for (const ci of t.checklistItems ?? []) {
      if (filter?.onlyIncomplete && ci.isCompleted) continue;
      out.push({
        id: ci._id,
        taskId: t._id,
        taskTitle: t.title,
        groupId: t.groupId,
        taskType: t.taskType,
        title: ci.title,
        isCompleted: ci.isCompleted,
        tag: extractChecklistTag(ci.title),
      });
    }
  }
  return out;
}

export interface ProgressScopeFilter {
  taskId?: string;
  taskIds?: string[];
  groupIds?: string[];
  checklistItemIds?: string[];
  sessionIds?: string[];
  targetSessionId?: string;
  includeCompletedChecklist?: boolean;
  includeGroups?: boolean;
  includeChecklists?: boolean;
  includeSessions?: boolean;
  scopeLabel?: string;
}

function splitCsvParam(raw: string | null): string[] | undefined {
  if (!raw) return undefined;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? Array.from(new Set(list)) : undefined;
}

export function parseProgressScopeParams(
  searchParams: URLSearchParams
): ProgressScopeFilter {
  const taskId = searchParams.get("taskId")?.trim() || undefined;
  const taskIds = splitCsvParam(searchParams.get("taskIds"));
  const groupIds = splitCsvParam(searchParams.get("groupIds"));
  const checklistItemIds = splitCsvParam(searchParams.get("checklistItemIds"));
  const sessionIds = splitCsvParam(searchParams.get("sessionIds"));
  const targetSessionId = searchParams.get("targetSessionId")?.trim() || undefined;
  const rawIncludeCompleted = searchParams.get("includeCompletedChecklist");
  const includeCompletedChecklist =
    rawIncludeCompleted === "false" ? false : true;
  const includeGroups = searchParams.get("includeGroups") === "false" ? false : true;
  const includeChecklists =
    searchParams.get("includeChecklists") === "false" ? false : true;
  const includeSessions =
    searchParams.get("includeSessions") === "false" ? false : true;
  const scopeLabel =
    searchParams.get("scopeLabel")?.trim().slice(0, 160) || undefined;

  return {
    taskId,
    taskIds,
    groupIds,
    checklistItemIds,
    sessionIds,
    targetSessionId,
    includeCompletedChecklist,
    includeGroups,
    includeChecklists,
    includeSessions,
    scopeLabel,
  };
}

export function serializeProgressScopeFilter(
  filter: ProgressScopeFilter
): URLSearchParams {
  const qs = new URLSearchParams();
  if (filter.taskId) qs.set("taskId", filter.taskId);
  if (filter.taskIds?.length) qs.set("taskIds", filter.taskIds.join(","));
  if (filter.groupIds?.length) qs.set("groupIds", filter.groupIds.join(","));
  if (filter.checklistItemIds?.length) {
    qs.set("checklistItemIds", filter.checklistItemIds.join(","));
  }
  if (filter.sessionIds?.length) qs.set("sessionIds", filter.sessionIds.join(","));
  if (filter.targetSessionId) qs.set("targetSessionId", filter.targetSessionId);
  if (filter.includeCompletedChecklist === false) {
    qs.set("includeCompletedChecklist", "false");
  }
  if (filter.includeGroups === false) qs.set("includeGroups", "false");
  if (filter.includeChecklists === false) qs.set("includeChecklists", "false");
  if (filter.includeSessions === false) qs.set("includeSessions", "false");
  if (filter.scopeLabel) qs.set("scopeLabel", filter.scopeLabel);
  return qs;
}
