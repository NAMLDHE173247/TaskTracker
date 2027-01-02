"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderKanban,
  History,
  Layers,
  Search,
  X,
} from "lucide-react";
import {
  buildChecklistScopeOptions,
  buildProgressWeekScopes,
} from "@/lib/domain/progress-scopes";
import type { AiPromptManifest } from "@/lib/services/ai-shared";
import type { GroupDTO, LearningSessionDTO, TaskDTO } from "@/types/tracker";
import { AiManifestPanel } from "./AiManifestPanel";

export interface AiScopeValue {
  mode: "all" | "custom";
  groupIds: string[];
  taskIds: string[];
  checklistItemIds: string[];
  sessionIds: string[];
  includeCompletedChecklist: boolean;
  includeGroups: boolean;
  includeChecklists: boolean;
  includeSessions: boolean;
}

type PickerPanel = "week" | "group" | "task" | "checklist" | "session" | "manifest";

function toggleInList(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function toggleManyInList(list: string[], ids: string[]): string[] {
  const allSelected = ids.length > 0 && ids.every((id) => list.includes(id));
  if (allSelected) {
    const drop = new Set(ids);
    return list.filter((id) => !drop.has(id));
  }
  return Array.from(new Set([...list, ...ids]));
}

export function AiScopeSelector({
  accentColor,
  label,
  allLabel = "Tất cả tiến độ",
  groups,
  tasks,
  recentSessions = [],
  showSessionsTab = false,
  manifest = null,
  value,
  onChange,
  loading = false,
}: {
  accentColor: "blue" | "purple";
  label: string;
  allLabel?: string;
  groups: GroupDTO[];
  tasks: TaskDTO[];
  recentSessions?: LearningSessionDTO[];
  showSessionsTab?: boolean;
  manifest?: AiPromptManifest | null;
  value: AiScopeValue;
  onChange: (next: AiScopeValue) => void;
  loading?: boolean;
}) {
  // Segmented bar (matching Image 2): 1 active panel below at a time while preserving ALL multi-selections!
  const [activePanel, setActivePanel] = useState<PickerPanel | null>(null);
  const [searchByPanel, setSearchByPanel] = useState<Record<Exclude<PickerPanel, "manifest">, string>>({
    week: "",
    group: "",
    task: "",
    checklist: "",
    session: "",
  });
  const [checkFilter, setCheckFilter] = useState<"all" | "incomplete" | "completed">("all");

  const activeBg =
    accentColor === "blue" ? "bg-[#007aff] text-white" : "bg-[#5856d6] text-white";
  const selectedTint =
    accentColor === "blue"
      ? "bg-[#007aff]/12 border-[#007aff]/35 text-[#007aff]"
      : "bg-[#5856d6]/12 border-[#5856d6]/35 text-[#5856d6]";
  const accentText =
    accentColor === "blue" ? "text-[#007aff]" : "text-[#5856d6]";
  const accentBorder =
    accentColor === "blue" ? "border-[#007aff]/20" : "border-[#5856d6]/15";

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.isArchived),
    [tasks]
  );
  const { weeks, groupScopes } = useMemo(
    () => buildProgressWeekScopes(groups, activeTasks),
    [groups, activeTasks]
  );
  const groupNameMap = useMemo(
    () => new Map(groups.map((g) => [g._id, g.name])),
    [groups]
  );
  const taskMap = useMemo(
    () => new Map(activeTasks.map((t) => [t._id, t])),
    [activeTasks]
  );
  const sessionMap = useMemo(
    () => new Map(recentSessions.map((s) => [s._id, s])),
    [recentSessions]
  );
  const checklistOptions = useMemo(
    () =>
      buildChecklistScopeOptions(activeTasks, {
        taskIds: value.taskIds.length > 0 ? value.taskIds : undefined,
        groupIds: value.groupIds.length > 0 ? value.groupIds : undefined,
      }),
    [activeTasks, value.taskIds, value.groupIds]
  );
  const checklistMap = useMemo(
    () => new Map(checklistOptions.map((c) => [c.id, c])),
    [checklistOptions]
  );

  const isAllGroups = value.groupIds.length === 0;
  const isAllTasks = value.taskIds.length === 0;
  const isAllChecklists = value.checklistItemIds.length === 0;
  const isAllSessions = value.sessionIds.length === 0;
  const isAllScope = isAllGroups && isAllTasks;

  const hasAnySelection =
    !isAllGroups || !isAllTasks || !isAllChecklists || !isAllSessions;

  function updateCustom(patch: Partial<AiScopeValue>) {
    const next: AiScopeValue = { ...value, ...patch };
    // Auto-collapse full selections back to [] (default = take ALL, never dump 200 chips or huge URLs!)
    if (groupScopes.length > 0 && next.groupIds.length >= groupScopes.length) {
      next.groupIds = [];
    }
    if (activeTasks.length > 0 && next.taskIds.length >= activeTasks.length) {
      next.taskIds = [];
    }
    if (
      checklistOptions.length > 0 &&
      next.checklistItemIds.length >= checklistOptions.length
    ) {
      next.checklistItemIds = [];
    }
    if (recentSessions.length > 0 && next.sessionIds.length >= recentSessions.length) {
      next.sessionIds = [];
    }
    const hasFilter =
      next.groupIds.length > 0 ||
      next.taskIds.length > 0 ||
      next.checklistItemIds.length > 0 ||
      next.sessionIds.length > 0;
    next.mode = hasFilter ? "custom" : "all";
    onChange(next);
  }

  function togglePanel(panel: PickerPanel) {
    setActivePanel((prev) => (prev === panel ? null : panel));
  }

  function selectAllTasksOnly() {
    onChange({
      ...value,
      mode: "all",
      groupIds: [],
      taskIds: [],
      checklistItemIds: [],
      sessionIds: [],
      includeGroups: true,
      includeChecklists: true,
      includeSessions: true,
    });
  }

  function clearAllFilters() {
    setActivePanel(null);
    onChange({
      mode: "all",
      groupIds: [],
      taskIds: [],
      checklistItemIds: [],
      sessionIds: [],
      includeCompletedChecklist: value.includeCompletedChecklist,
      includeGroups: true,
      includeChecklists: true,
      includeSessions: true,
    });
  }

  const summaryParts: string[] = [];
  if (!hasAnySelection) {
    summaryParts.push(
      `Mặc định lấy hết (${groupScopes.length} nhóm · ${activeTasks.length} buổi · ${checklistOptions.length} checklist${showSessionsTab ? ` · ${recentSessions.length} buổi đã học` : ""})`
    );
  } else {
    summaryParts.push(
      isAllGroups
        ? `Tất cả nhóm (${groupScopes.length})`
        : `${value.groupIds.length}/${groupScopes.length} nhóm`
    );
    summaryParts.push(
      isAllTasks
        ? `Tất cả buổi (${activeTasks.length})`
        : `${value.taskIds.length}/${activeTasks.length} buổi`
    );
    summaryParts.push(
      isAllChecklists
        ? `Tất cả checklist (${checklistOptions.length})`
        : `${value.checklistItemIds.length} checklist ★`
    );
    if (showSessionsTab) {
      summaryParts.push(
        isAllSessions
          ? `Tất cả buổi đã học`
          : `${value.sessionIds.length} buổi đã học`
      );
    }
  }

  const panelDefs: Array<{
    id: PickerPanel;
    allText: string;
    narrowedText: string;
    icon: React.ComponentType<{ className?: string }>;
    selectedCount: number;
    totalCount: number;
    disabled: boolean;
  }> = [
    ...(weeks.length > 0
      ? [
          {
            id: "week" as PickerPanel,
            allText: "Tất cả tuần",
            narrowedText: "Theo tuần",
            icon: CalendarRange,
            selectedCount: weeks.filter(
              (w) =>
                w.groupIds.length > 0 &&
                w.groupIds.every((id) => value.groupIds.includes(id))
            ).length,
            totalCount: weeks.length,
            disabled: false,
          },
        ]
      : []),
    {
      id: "group",
      allText: "Tất cả nhóm",
      narrowedText: "Nhóm",
      icon: FolderKanban,
      selectedCount: value.groupIds.length,
      totalCount: groupScopes.length,
      disabled: groupScopes.length === 0,
    },
    {
      id: "task",
      allText: "Tất cả buổi / bài",
      narrowedText: "Buổi / Bài",
      icon: CalendarDays,
      selectedCount: value.taskIds.length,
      totalCount: activeTasks.length,
      disabled: activeTasks.length === 0,
    },
    {
      id: "checklist",
      allText: "Tất cả checklist",
      narrowedText: "Checklist",
      icon: CheckSquare,
      selectedCount: value.checklistItemIds.length,
      totalCount: checklistOptions.length,
      disabled: checklistOptions.length === 0,
    },
  ];
  if (showSessionsTab && recentSessions.length > 0) {
    panelDefs.push({
      id: "session",
      allText: "Tất cả buổi đã học",
      narrowedText: "Buổi đã học",
      icon: History,
      selectedCount: value.sessionIds.length,
      totalCount: recentSessions.length,
      disabled: false,
    });
  }

  function renderPanelBody(panel: PickerPanel) {
    if (panel === "manifest") {
      return <AiManifestPanel key="manifest" manifest={manifest} embedded />;
    }
    const q = (searchByPanel[panel] || "").trim().toLowerCase();
    const setQ = (next: string) =>
      setSearchByPanel((prev) => ({ ...prev, [panel]: next }));

    if (panel === "week") {
      const list = q
        ? weeks.filter(
            (w) =>
              w.label.toLowerCase().includes(q) ||
              w.groupNames.some((n) => n.toLowerCase().includes(q))
          )
        : weeks;
      return (
        <div key="week" className="rounded-xl border border-black/[0.08] bg-white p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#1d1d1f]">
              Chọn tuần (tự tick toàn bộ nhóm trong tuần)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateCustom({
                    groupIds: toggleManyInList(
                      value.groupIds,
                      list.flatMap((w) => w.groupIds)
                    ),
                  })
                }
                className={`text-[11px] font-medium hover:underline ${accentText}`}
              >
                Chọn / Bỏ tất cả
              </button>
              <button type="button" onClick={() => togglePanel("week")} className="text-[#86868b] hover:text-[#1d1d1f]">
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
            {list.map((w) => {
              const checked =
                w.groupIds.length > 0 &&
                w.groupIds.every((id) => value.groupIds.includes(id));
              return (
                <label
                  key={w.id}
                  className="flex items-start gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      updateCustom({
                        groupIds: toggleManyInList(value.groupIds, w.groupIds),
                      })
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="text-[#1d1d1f]">{w.label}</strong>{" "}
                    <span className="text-[#6e6e73]">
                      ({w.taskCount} mục: {w.groupNames.join(", ")})
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    if (panel === "group") {
      const list = q
        ? groupScopes.filter((g) => g.label.toLowerCase().includes(q))
        : groupScopes;
      return (
        <div key="group" className="rounded-xl border border-black/[0.08] bg-white p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#1d1d1f] shrink-0">
              {isAllGroups ? `Tất cả nhóm (${groupScopes.length})` : `Đang lọc (${value.groupIds.length}/${groupScopes.length})`}
            </span>
            <div className="relative flex-1 min-w-[140px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#86868b]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Lọc nhóm..."
                className="w-full rounded-lg border border-black/10 bg-[#f5f5f7] py-1 pl-7 pr-2 text-[11px] focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                updateCustom({
                  groupIds: toggleManyInList(
                    value.groupIds,
                    list.flatMap((g) => g.groupIds)
                  ),
                })
              }
              className={`text-[11px] font-medium hover:underline ${accentText}`}
            >
              Chọn / Bỏ tất cả
            </button>
            <button type="button" onClick={() => togglePanel("group")} className="text-[#86868b] hover:text-[#1d1d1f]">
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
            {list.map((g) => {
              const gid = g.groupIds[0];
              return (
                <label
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={value.groupIds.includes(gid)}
                      onChange={() =>
                        updateCustom({ groupIds: toggleInList(value.groupIds, gid) })
                      }
                    />
                    <span className="truncate font-medium text-[#1d1d1f]">{g.label}</span>
                  </span>
                  <span className="shrink-0 text-[#86868b]">{g.taskCount} mục</span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    if (panel === "task") {
      const list = q
        ? activeTasks.filter((t) => {
            const gName = t.groupId ? groupNameMap.get(t.groupId) || "" : "";
            return (
              t.title.toLowerCase().includes(q) ||
              gName.toLowerCase().includes(q)
            );
          })
        : activeTasks;
      return (
        <div key="task" className="rounded-xl border border-black/[0.08] bg-white p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#1d1d1f] shrink-0">
              {isAllTasks ? `Tất cả buổi / bài (${activeTasks.length})` : `Đang lọc (${value.taskIds.length}/${activeTasks.length})`}
            </span>
            <div className="relative flex-1 min-w-[140px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#86868b]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Lọc học phần..."
                className="w-full rounded-lg border border-black/10 bg-[#f5f5f7] py-1 pl-7 pr-2 text-[11px] focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                updateCustom({
                  taskIds: toggleManyInList(
                    value.taskIds,
                    list.map((t) => t._id)
                  ),
                })
              }
              className={`text-[11px] font-medium hover:underline ${accentText}`}
            >
              Chọn / Bỏ tất cả
            </button>
            <button type="button" onClick={() => togglePanel("task")} className="text-[#86868b] hover:text-[#1d1d1f]">
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {list.map((t) => {
              const gName = t.groupId ? groupNameMap.get(t.groupId) : null;
              return (
                <label
                  key={t._id}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={value.taskIds.includes(t._id)}
                      onChange={() =>
                        updateCustom({ taskIds: toggleInList(value.taskIds, t._id) })
                      }
                    />
                    <span className="truncate font-medium text-[#1d1d1f]">{t.title}</span>
                    {t.taskType === "daily" && (
                      <span className="shrink-0 rounded-full bg-[#ff9500]/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#9a5700]">
                        Hằng ngày
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-[#86868b]">
                    {gName ? `${gName} · ` : ""}
                    {t.checklistItems.length} check
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    if (panel === "checklist") {
      const list = checklistOptions.filter((c) => {
        if (checkFilter === "incomplete" && c.isCompleted) return false;
        if (checkFilter === "completed" && !c.isCompleted) return false;
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.taskTitle.toLowerCase().includes(q)
        );
      });
      return (
        <div key="checklist" className="rounded-xl border border-black/[0.08] bg-white p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#1d1d1f] shrink-0">
              {isAllChecklists ? `Tất cả checklist (${checklistOptions.length})` : `Trọng tâm (${value.checklistItemIds.length}/${checklistOptions.length})`}
            </span>
            <div className="relative flex-1 min-w-[140px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#86868b]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Lọc checklist..."
                className="w-full rounded-lg border border-black/10 bg-[#f5f5f7] py-1 pl-7 pr-2 text-[11px] focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <div className="flex rounded-lg bg-black/[0.05] p-0.5 text-[10px]">
              {(
                [
                  ["all", "Tất cả"],
                  ["incomplete", "Chưa xong"],
                  ["completed", "Đã xong"],
                ] as const
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCheckFilter(id)}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    checkFilter === id
                      ? "bg-white text-[#1d1d1f] shadow-xs"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                updateCustom({
                  checklistItemIds: toggleManyInList(
                    value.checklistItemIds,
                    list.map((c) => c.id)
                  ),
                })
              }
              className={`text-[11px] font-medium hover:underline ${accentText}`}
            >
              Chọn / Bỏ tất cả
            </button>
            <button type="button" onClick={() => togglePanel("checklist")} className="text-[#86868b] hover:text-[#1d1d1f]">
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[10.5px] text-[#6e6e73] px-0.5">
            {isAllChecklists
              ? "Mặc định đang copy toàn bộ checklist — KHÔNG cần tích hết. Chỉ tích nếu muốn gắn ★ trọng tâm cho vài mục cụ thể."
              : "Các mục đã tích sẽ được gắn ★ TRỌNG TÂM để AI bám sát (vẫn giữ các mục khác trong prompt)."}
          </p>
          <label className="flex items-center gap-2 text-[11px] text-[#48484a] px-0.5">
            <input
              type="checkbox"
              checked={value.includeCompletedChecklist}
              onChange={(e) =>
                onChange({ ...value, includeCompletedChecklist: e.target.checked })
              }
            />
            Gửi kèm checklist đã hoàn thành (các mục tick bên dưới sẽ gắn <strong>★ TRỌNG TÂM</strong> để AI bám sát)
          </label>
          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {list.map((c) => (
              <label
                key={c.id}
                className="flex items-start gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={value.checklistItemIds.includes(c.id)}
                  onChange={() =>
                    updateCustom({
                      checklistItemIds: toggleInList(value.checklistItemIds, c.id),
                    })
                  }
                  className="mt-0.5"
                />
                <span className="min-w-0 flex-1">
                  <span className={c.isCompleted ? "line-through text-[#86868b]" : "text-[#1d1d1f]"}>
                    {c.title}
                  </span>
                  <span className="block text-[10px] text-[#86868b]">
                    {c.taskTitle}
                    {c.isCompleted ? " · Đã xong" : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>
      );
    }

    // session panel
    const list = q
      ? recentSessions.filter(
          (s) =>
            s.title.toLowerCase().includes(q) || s.sessionDate.includes(q)
        )
      : recentSessions;
    return (
      <div key="session" className="rounded-xl border border-black/[0.08] bg-white p-2.5 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-[#1d1d1f] shrink-0">
            Buổi học đã học ({value.sessionIds.length}/{recentSessions.length})
          </span>
          <div className="relative flex-1 min-w-[140px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#86868b]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Lọc buổi học..."
              className="w-full rounded-lg border border-black/10 bg-[#f5f5f7] py-1 pl-7 pr-2 text-[11px] focus:bg-white focus:border-[#007aff] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              updateCustom({
                sessionIds: toggleManyInList(
                  value.sessionIds,
                  list.map((s) => s._id)
                ),
              })
            }
            className={`text-[11px] font-medium hover:underline ${accentText}`}
          >
            Chọn / Bỏ tất cả
          </button>
          <button type="button" onClick={() => togglePanel("session")} className="text-[#86868b] hover:text-[#1d1d1f]">
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="text-[10.5px] text-[#6e6e73] px-0.5">
          Tick các buổi đã học để AI bám sát lịch sử &amp; lỗi sai. Học phần không thuộc buổi đã chọn vẫn tự kèm 3 buổi gần nhất của nó.
        </p>
        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
          {list.map((s) => (
            <label
              key={s._id}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={value.sessionIds.includes(s._id)}
                  onChange={() =>
                    updateCustom({ sessionIds: toggleInList(value.sessionIds, s._id) })
                  }
                />
                <span className="truncate text-[#1d1d1f]">
                  <strong className="font-mono text-[10.5px]">{s.sessionDate}</strong>{" "}
                  {s.title}
                </span>
              </span>
              <span className="shrink-0 text-[10px] text-[#86868b]">
                {s.recordCount ?? 0} task
              </span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-2.5 border-t pt-2.5 ${accentBorder}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1d1d1f]">
          {label}
          {!hasAnySelection && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${selectedTint}`}>
              ✓ Mặc định lấy hết
            </span>
          )}
        </span>
        <span className="text-[11px] text-[#6e6e73] tabular-nums">
          {loading
            ? "Đang cập nhật..."
            : `${summaryParts.join(" · ")}${manifest ? ` · ${manifest.totalChars.toLocaleString("vi-VN")} ký tự` : ""}`}
        </span>
      </div>

      <div className="space-y-2.5">
        {/* Bar 1 (on top): Pure CHECKBOXES controlling what gets included in prompt — COMPLETELY independent from the view bar below! */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={selectAllTasksOnly}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              isAllScope &&
              value.includeGroups &&
              value.includeChecklists &&
              (!showSessionsTab || value.includeSessions)
                ? `${activeBg} border-transparent`
                : "bg-white border-black/10 text-[#48484a] hover:bg-black/5"
            }`}
          >
            <input
              type="checkbox"
              readOnly
              checked={
                isAllScope &&
                value.includeGroups &&
                value.includeChecklists &&
                (!showSessionsTab || value.includeSessions)
              }
              className="pointer-events-none h-3 w-3 accent-current"
            />
            {allLabel} ({activeTasks.length})
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...value, includeGroups: !value.includeGroups })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              value.includeGroups
                ? selectedTint
                : "bg-white border-black/10 text-[#86868b] hover:bg-black/5"
            }`}
          >
            <input
              type="checkbox"
              readOnly
              checked={value.includeGroups}
              className="pointer-events-none h-3 w-3 accent-current"
            />
            {isAllGroups
              ? `Tất cả nhóm (${groupScopes.length})`
              : `Nhóm (${value.groupIds.length}/${groupScopes.length})`}
          </button>

          <button
            type="button"
            onClick={selectAllTasksOnly}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              isAllTasks
                ? selectedTint
                : "bg-white border-black/10 text-[#1d1d1f] hover:bg-black/5"
            }`}
          >
            <input
              type="checkbox"
              readOnly
              checked={isAllTasks}
              className="pointer-events-none h-3 w-3 accent-current"
            />
            {isAllTasks
              ? `Tất cả buổi / bài (${activeTasks.length})`
              : `Buổi / Bài (${value.taskIds.length}/${activeTasks.length})`}
          </button>

          <button
            type="button"
            onClick={() =>
              onChange({ ...value, includeChecklists: !value.includeChecklists })
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              value.includeChecklists
                ? selectedTint
                : "bg-white border-black/10 text-[#86868b] hover:bg-black/5"
            }`}
          >
            <input
              type="checkbox"
              readOnly
              checked={value.includeChecklists}
              className="pointer-events-none h-3 w-3 accent-current"
            />
            {isAllChecklists
              ? `Tất cả checklist (${checklistOptions.length})`
              : `Checklist (${value.checklistItemIds.length}/${checklistOptions.length})`}
          </button>

          {showSessionsTab && recentSessions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onChange({ ...value, includeSessions: !value.includeSessions })
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                value.includeSessions
                  ? selectedTint
                  : "bg-white border-black/10 text-[#86868b] hover:bg-black/5"
              }`}
            >
              <input
                type="checkbox"
                readOnly
                checked={value.includeSessions}
                className="pointer-events-none h-3 w-3 accent-current"
              />
              {isAllSessions
                ? `Tất cả buổi đã học (${recentSessions.length})`
                : `Buổi đã học (${value.sessionIds.length}/${recentSessions.length})`}
            </button>
          )}
        </div>

        {/* Bar 2 (below): Segmented view bar — chooses WHICH panel to view */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-2xl bg-[#eef1f5] dark:bg-white/[0.06] p-1">
          <button
            type="button"
            onClick={() => setActivePanel(null)}
            className={`inline-flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition ${
              activePanel === null
                ? `${activeBg} shadow-xs`
                : "text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-white/60"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {allLabel}
            {activePanel === null && <Check className="h-3.5 w-3.5" />}
          </button>

          {panelDefs.map((p) => {
            const Icon = p.icon;
            const isActive = activePanel === p.id;
            const hasPicked = p.selectedCount > 0;
            return (
              <button
                key={p.id}
                type="button"
                disabled={p.disabled}
                onClick={() => togglePanel(p.id)}
                className={`inline-flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition disabled:opacity-40 ${
                  isActive
                    ? `${activeBg} shadow-xs`
                    : hasPicked
                      ? "bg-white/85 text-[#1d1d1f] shadow-2xs"
                      : "text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-white/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {hasPicked ? `${p.narrowedText} (${p.selectedCount})` : p.narrowedText}
                {isActive && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}

          {manifest && (
            <button
              key="manifest"
              type="button"
              onClick={() => togglePanel("manifest")}
              className={`inline-flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition ${
                activePanel === "manifest"
                  ? `${activeBg} shadow-xs`
                  : "text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-white/60"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Trong prompt có gì
              {activePanel === "manifest" && <Check className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

      {/* Combined selection chips bar — compact & capped so it NEVER floods the modal */}
      {hasAnySelection && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/75 border border-black/[0.06] px-2.5 py-1.5 text-[10.5px]">
          <span className="font-semibold text-[#6e6e73] mr-0.5">Đang lọc:</span>
          {value.groupIds.slice(0, 5).map((gid) => (
            <span
              key={`g-${gid}`}
              className="inline-flex items-center gap-1 rounded-full bg-black/[0.06] px-2 py-0.5 text-[#1d1d1f]"
            >
              Nhóm: {groupNameMap.get(gid) || gid}
              <button
                type="button"
                onClick={() => updateCustom({ groupIds: value.groupIds.filter((x) => x !== gid) })}
                className="text-[#6e6e73] hover:text-[#ff3b30]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          {value.groupIds.length > 5 && (
            <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[#6e6e73]">
              +{value.groupIds.length - 5} nhóm khác
            </span>
          )}
          {value.taskIds.slice(0, 5).map((tid) => (
            <span
              key={`t-${tid}`}
              className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2 py-0.5 text-[#007aff]"
            >
              {taskMap.get(tid)?.title || tid}
              <button
                type="button"
                onClick={() => updateCustom({ taskIds: value.taskIds.filter((x) => x !== tid) })}
                className="hover:text-[#ff3b30]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          {value.taskIds.length > 5 && (
            <span className="rounded-full bg-[#007aff]/10 px-2 py-0.5 text-[#007aff]">
              +{value.taskIds.length - 5} bài khác
            </span>
          )}
          {value.checklistItemIds.slice(0, 5).map((cid) => (
            <span
              key={`c-${cid}`}
              className="inline-flex items-center gap-1 rounded-full bg-[#5856d6]/12 px-2 py-0.5 text-[#5856d6]"
            >
              ★ {checklistMap.get(cid)?.title || cid}
              <button
                type="button"
                onClick={() =>
                  updateCustom({
                    checklistItemIds: value.checklistItemIds.filter((x) => x !== cid),
                  })
                }
                className="hover:text-[#ff3b30]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          {value.checklistItemIds.length > 5 && (
            <span className="rounded-full bg-[#5856d6]/12 px-2 py-0.5 text-[#5856d6]">
              +{value.checklistItemIds.length - 5} checklist khác
            </span>
          )}
          {value.sessionIds.slice(0, 5).map((sid) => {
            const s = sessionMap.get(sid);
            return (
              <span
                key={`s-${sid}`}
                className="inline-flex items-center gap-1 rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[#9a5700]"
              >
                Buổi {s ? `${s.sessionDate} · ${s.title}` : sid}
                <button
                  type="button"
                  onClick={() =>
                    updateCustom({ sessionIds: value.sessionIds.filter((x) => x !== sid) })
                  }
                  className="hover:text-[#ff3b30]"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
          {value.sessionIds.length > 5 && (
            <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[#9a5700]">
              +{value.sessionIds.length - 5} buổi khác
            </span>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="ml-auto text-[#ff3b30] hover:underline font-medium"
          >
            Lấy lại tất cả
          </button>
        </div>
      )}

          {/* Render ONLY the active segmented panel below the bar */}
          {activePanel && renderPanelBody(activePanel)}
      </div>
    </div>
  );
}
