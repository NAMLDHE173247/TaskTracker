"use client";

import { ActionTip, HelpTip } from "./HelpTip";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Blocks,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  getCachedListBundle,
  invalidateListBundle,
  setCachedListBundle,
} from "@/lib/list-bundle-cache";
import type {
  CustomFieldDTO,
  GroupDTO,
  ListDTO,
  ListViewDTO,
  MasteryLevelDTO,
  StatusDTO,
  TaskDTO,
  WorkspaceDTO,
} from "@/types/tracker";
import type { TodaySummary } from "./ShellContext";

const DailyBoard = dynamic(() => import("./DailyBoard").then((m) => m.DailyBoard), { loading: LoadingPanel });
const NewTaskModal = dynamic(() => import("./NewTaskModal").then((m) => m.NewTaskModal), { loading: LoadingPanel });
const ViewColumnsModal = dynamic(() => import("./ViewColumnsModal").then((m) => m.ViewColumnsModal), { loading: LoadingPanel });
const CustomFieldModal = dynamic(() => import("./CustomFieldModal").then((m) => m.CustomFieldModal), { loading: LoadingPanel });
const ImportWizardModal = dynamic(() => import("./ImportWizardModal").then((m) => m.ImportWizardModal), { loading: LoadingPanel });
const AiUpdateModal = dynamic(() => import("./AiUpdateModal").then((m) => m.AiUpdateModal), { loading: LoadingPanel });
const MediaTimelineView = dynamic(() => import("./MediaTimelineView").then((m) => m.MediaTimelineView), { loading: LoadingPanel });

const BUILTIN_HEADERS: Record<string, string> = {
  title: "Nội dung học",
  group: "Giai đoạn",
  mastery: "Thành thạo",
  status: "Trạng thái",
  checklist: "Checklist",
  nextReviewDate: "Ngày ôn",
  latestResult: "Kết quả gần nhất",
  knowledge: "Kiến thức",
  practice: "Thực hành",
  notes: "Ghi chú",
};

export function ListTasksView({
  listId,
  workspaces,
  lists,
  masteryLevels,
  onShellRefresh,
  onTodaySummaryChange,
}: {
  listId: string;
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
  onShellRefresh: () => void;
  onTodaySummaryChange?: React.Dispatch<React.SetStateAction<TodaySummary | null>>;
}) {
  const router = useRouter();
  const [list, setList] = useState<ListDTO | null>(null);
  const [groups, setGroups] = useState<GroupDTO[]>([]);
  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDTO[]>([]);
  const [views, setViews] = useState<ListViewDTO[]>([]);
  const [activeViewId, setActiveViewId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cfFilters, setCfFilters] = useState<Record<string, string>>({});
  const [showArchived, setShowArchived] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  const [newGroupName, setNewGroupName] = useState("");
  const [showGroupInput, setShowGroupInput] = useState(false);

  const [showNewTask, setShowNewTask] = useState(false);
  const [showColumnsModal, setShowColumnsModal] = useState(false);
  const [showCustomFieldsModal, setShowCustomFieldsModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [aiUpdateMode, setAiUpdateMode] = useState<
    "progress" | "structure" | null
  >(null);
  const [loadingScopeKey, setLoadingScopeKey] = useState<string | null>(null);
  const [copiedScopeKey, setCopiedScopeKey] = useState<string | null>(null);
  const [progressReportModal, setProgressReportModal] = useState<{
    title: string;
    markdown: string;
  } | null>(null);

  async function fetchProgressMarkdown(params: {
    taskId?: string;
    taskIds?: string[];
    groupIds?: string[];
    scopeLabel?: string;
  }): Promise<string | null> {
    if (!list) return null;
    const qs = new URLSearchParams({ listId: list._id });
    if (params.taskId) qs.set("taskId", params.taskId);
    if (params.taskIds?.length) qs.set("taskIds", params.taskIds.join(","));
    if (params.groupIds?.length) qs.set("groupIds", params.groupIds.join(","));
    if (params.scopeLabel) qs.set("scopeLabel", params.scopeLabel);

    const res = await fetch(`/api/export/summary?${qs.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data.markdown as string) || null;
  }

  async function copyProgressScope(
    scopeKey: string,
    params: {
      taskId?: string;
      taskIds?: string[];
      groupIds?: string[];
      scopeLabel?: string;
    }
  ) {
    if (!list) return;
    setLoadingScopeKey(scopeKey);
    try {
      const markdown = await fetchProgressMarkdown(params);
      if (!markdown) return;
      const copied = await copyTextToClipboard(markdown);
      if (copied) {
        setCopiedScopeKey(scopeKey);
        setTimeout(() => {
          setCopiedScopeKey((curr) => (curr === scopeKey ? null : curr));
        }, 2200);
      } else {
        setProgressReportModal({
          title: params.scopeLabel
            ? `${list.name} — ${params.scopeLabel}`
            : list.name,
          markdown,
        });
      }
    } finally {
      setLoadingScopeKey(null);
    }
  }

  async function openProgressPreview(
    scopeKey: string,
    title: string,
    params: {
      taskId?: string;
      taskIds?: string[];
      groupIds?: string[];
      scopeLabel?: string;
    }
  ) {
    if (!list) return;
    setLoadingScopeKey(scopeKey);
    try {
      const markdown = await fetchProgressMarkdown(params);
      if (markdown) {
        setProgressReportModal({ title, markdown });
      }
    } finally {
      setLoadingScopeKey(null);
    }
  }

  const bundleAbortRef = useRef<AbortController | null>(null);
  const shellList = lists.find((l) => l._id === listId);
  const isDaily = shellList?.defaultView === "daily";

  const applyBundle = useCallback((bundle: {
    list: ListDTO;
    groups?: GroupDTO[];
    statuses?: StatusDTO[];
    tasks?: TaskDTO[];
    customFields?: CustomFieldDTO[];
    views?: ListViewDTO[];
  }) => {
    setList(bundle.list);
    setGroups(bundle.groups || []);
    setStatuses(bundle.statuses || []);
    setTasks(bundle.tasks || []);
    setCustomFields(bundle.customFields || []);
    const loadedViews = bundle.views || [];
    setViews(loadedViews);
    setActiveViewId((prev) => {
      if (prev && loadedViews.some((v) => v._id === prev)) return prev;
      if (loadedViews.length === 0) return "";
      const def = loadedViews.find((v) => v.isDefault) || loadedViews[0];
      return def._id;
    });
  }, []);

  const loadListData = useCallback(async (force = true) => {
    if (force) {
      invalidateListBundle(listId);
    } else {
      const cached = getCachedListBundle<Parameters<typeof applyBundle>[0]>(
        listId,
        showArchived
      );
      if (cached) {
        applyBundle(cached);
        return;
      }
    }

    bundleAbortRef.current?.abort();
    const controller = new AbortController();
    bundleAbortRef.current = controller;

    try {
      const res = await fetch(
        `/api/lists/${listId}/bundle?includeArchived=${showArchived}`,
        { signal: controller.signal }
      );
      if (!res.ok || controller.signal.aborted) return;
      const bundle = await res.json();
      if (controller.signal.aborted) return;
      setCachedListBundle(listId, showArchived, bundle);
      applyBundle(bundle);
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        // Ignore transient errors cleanly
      }
    }
  }, [listId, showArchived, applyBundle]);

  useEffect(() => {
    if (!isDaily) loadListData(false);
    return () => {
      bundleAbortRef.current?.abort();
    };
  }, [isDaily, loadListData]);

  const resolvedList = list || shellList || null;

  if (!resolvedList) {
    return (
      <div className="mac-card rounded-3xl p-8 text-center text-sm text-[#86868b]">
        Đang tải dữ liệu...
      </div>
    );
  }

  if (resolvedList.defaultView === "daily") {
    return (
      <DailyBoard
        key={resolvedList._id}
        workspaces={workspaces}
        lists={lists}
        masteryLevels={masteryLevels}
        scopedListId={resolvedList._id}
        onShellRefresh={onShellRefresh}
        onTodaySummaryChange={onTodaySummaryChange}
      />
    );
  }

  if (!list) {
    return (
      <div className="mac-card rounded-3xl p-8 text-center text-sm text-[#86868b]">
        Đang tải dữ liệu...
      </div>
    );
  }

  const workspace = workspaces.find((w) => w._id === list.workspaceId);
  const activeView =
    views.find((v) => v._id === activeViewId) || views[0] || null;
  const visibleColumns = (activeView?.columns || [])
    .filter((c) => c.visible)
    .sort((a, b) => a.position - b.position);

  const statusMap = new Map(statuses.map((s) => [s._id, s]));
  const groupMap = new Map(groups.map((g) => [g._id, g]));
  const masteryMap = new Map(masteryLevels.map((m) => [m.level, m]));
  const cfMap = new Map(customFields.map((cf) => [cf.key, cf]));

  const isTimelineView = activeView?.type === "timeline";
  const hasMediaCatalogFields = cfMap.has("age_rating");
  const filterableCfKeys = ["age_rating", "genre", "region_group", "access_level"].filter(
    (k) => cfMap.get(k)?.type === "select"
  );
  const activeCfFilterCount = Object.values(cfFilters).filter(Boolean).length;
  const hasAnyFilter = Boolean(statusFilter || searchQuery.trim() || activeCfFilterCount > 0);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTasks = tasks.filter((t) => {
    if (statusFilter && t.statusId !== statusFilter) return false;
    for (const [k, v] of Object.entries(cfFilters)) {
      if (v && String(t.customValues?.[k] ?? "") !== v) return false;
    }
    if (normalizedQuery) {
      const hay = [
        t.title,
        typeof t.customValues?.style === "string" ? t.customValues.style : "",
        typeof t.customValues?.country === "string" ? t.customValues.country : "",
        typeof t.customValues?.original_format === "string" ? t.customValues.original_format : "",
        typeof t.customValues?.decision_reason === "string" ? t.customValues.decision_reason : "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const statusCounts = new Map<string, number>();
  for (const t of tasks) {
    if (t.statusId) {
      statusCounts.set(t.statusId, (statusCounts.get(t.statusId) ?? 0) + 1);
    }
  }

  const byGroup = new Map<string, TaskDTO[]>();
  for (const task of filteredTasks) {
    const key = task.groupId && groupMap.has(task.groupId) ? task.groupId : "";
    const items = byGroup.get(key) ?? [];
    items.push(task);
    byGroup.set(key, items);
  }
  const groupedSections = [
    ...groups.map((group) => ({ group, items: byGroup.get(group._id) ?? [] })),
    ...(byGroup.has("") ? [{ group: null, items: byGroup.get("")! }] : []),
  ];

  async function handleQuickStatusChange(taskId: string, nextStatusId: string) {
    const prevTasks = tasks;
    setTasks((curr) =>
      curr.map((t) => (t._id === taskId ? { ...t, statusId: nextStatusId } : t))
    );
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statusId: nextStatusId }),
    });
    if (!res.ok) {
      setTasks(prevTasks);
    } else {
      invalidateListBundle(listId);
    }
  }

  async function handleRestoreTask(taskId: string) {
    await fetch(`/api/tasks/${taskId}/restore`, { method: "POST" });
    await loadListData();
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim() || !list) return;
    await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: list.workspaceId,
        listId: list._id,
        name: newGroupName.trim(),
      }),
    });
    setNewGroupName("");
    setShowGroupInput(false);
    await loadListData();
  }

  function getColumnHeader(fieldKey: string) {
    if (fieldKey.startsWith("cf:")) {
      const k = fieldKey.slice(3);
      return cfMap.get(k)?.name || k;
    }
    return BUILTIN_HEADERS[fieldKey] || fieldKey;
  }

  function renderCell(task: TaskDTO, fieldKey: string) {
    if (fieldKey === "title") {
      const taskCopyKey = `task:${task._id}`;
      const isTaskCopied = copiedScopeKey === taskCopyKey;
      const isTaskLoading = loadingScopeKey === taskCopyKey;
      return (
        <div className="font-medium text-[#1d1d1f] flex items-center justify-between gap-2 min-w-[190px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className={task.isArchived ? "line-through text-[#86868b]" : ""}>
              {task.title}
            </span>
            {task.isArchived && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRestoreTask(task._id);
                }}
                className="rounded-full bg-[#007aff]/10 px-2 py-0.5 text-[10px] font-semibold text-[#007aff] flex items-center gap-1"
              >
                <RotateCcw className="h-2.5 w-2.5" /> Khôi phục
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={isTaskLoading}
            onClick={(e) => {
              e.stopPropagation();
              copyProgressScope(taskCopyKey, {
                taskId: task._id,
                scopeLabel: task.title,
              });
            }}
            title="Copy tiến độ mục / ngày này"
            className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium transition ${
              isTaskCopied
                ? "bg-[#34c759]/12 text-[#248a3d] opacity-100"
                : "text-[#86868b] opacity-60 hover:bg-black/[0.06] hover:text-[#1d1d1f] group-hover/row:opacity-100"
            }`}
          >
            {isTaskCopied ? (
              <Check className="h-3 w-3 text-[#34c759]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
        </div>
      );
    }

    if (fieldKey === "group") {
      const g = task.groupId ? groupMap.get(task.groupId) : null;
      return g ? (
        <span className="inline-block whitespace-nowrap rounded-full bg-black/[0.05] px-2.5 py-0.5 text-xs text-[#48484a]">
          {g.name}
        </span>
      ) : (
        <span className="text-xs text-[#aeaeb2]">—</span>
      );
    }

    if (fieldKey === "mastery") {
      const ml = masteryMap.get(task.masteryLevel);
      return (
        <span
          className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={{
            backgroundColor: `${ml?.color || "#5856d6"}18`,
            color: ml?.color || "#5856d6",
          }}
        >
          {ml?.name || `Mức ${task.masteryLevel}`}
        </span>
      );
    }

    if (fieldKey === "status") {
      const st = task.statusId ? statusMap.get(task.statusId) : null;
      return (
        <select
          value={task.statusId || ""}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => handleQuickStatusChange(task._id, e.target.value)}
          className="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium border border-black/[0.07] focus:outline-none"
          style={{
            backgroundColor: `${st?.color || "#64748b"}16`,
            color: st?.color || "#64748b",
          }}
        >
          {statuses.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>
      );
    }

    if (fieldKey === "checklist") {
      const p = task.checklistProgress || { completed: 0, total: 0, percent: 0 };
      if (p.total === 0) return <span className="text-xs text-[#aeaeb2]">—</span>;
      return (
        <div className="flex items-center gap-2 min-w-[90px]">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-black/[0.07]">
            <div
              className="h-full rounded-full bg-[#007aff]"
              style={{ width: `${p.percent}%` }}
            />
          </div>
          <span className="text-xs font-medium text-[#48484a]">
            {p.completed}/{p.total}
          </span>
        </div>
      );
    }

    if (fieldKey === "nextReviewDate") {
      return (
        <span className="whitespace-nowrap text-xs text-[#48484a]">
          {task.nextReviewDate || "—"}
        </span>
      );
    }

    if (fieldKey === "latestResult") {
      return (
        <span className="text-xs text-[#48484a] line-clamp-1 max-w-[220px]">
          {task.latestResult || "—"}
        </span>
      );
    }

    if (fieldKey === "knowledge") {
      return (
        <span className="text-xs text-[#48484a] line-clamp-1 max-w-[200px]">
          {task.knowledge || "—"}
        </span>
      );
    }

    if (fieldKey === "practice") {
      return (
        <span className="text-xs text-[#48484a] line-clamp-1 max-w-[200px]">
          {task.practice || "—"}
        </span>
      );
    }

    if (fieldKey === "notes") {
      return (
        <span className="text-xs text-[#48484a] line-clamp-1 max-w-[200px]">
          {task.notes || "—"}
        </span>
      );
    }

    if (fieldKey.startsWith("cf:")) {
      const key = fieldKey.slice(3);
      const cf = cfMap.get(key);
      const rawVal = (task.customValues || {})[key];
      if (rawVal === undefined || rawVal === null || rawVal === "") {
        return <span className="text-xs text-[#aeaeb2]">—</span>;
      }
      if (cf?.type === "checkbox") {
        return <span className="text-xs">{rawVal ? "✓ Có" : "Không"}</span>;
      }
      if (cf?.type === "url") {
        return (
          <a
            href={String(rawVal)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-xs text-[#007aff] hover:underline truncate block max-w-[160px]"
          >
            {String(rawVal)}
          </a>
        );
      }
      if (cf?.type === "select") {
        const opt = cf.options.find((o) => o.id === rawVal);
        return (
          <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs">
            {opt?.label || String(rawVal)}
          </span>
        );
      }
      if (cf?.type === "multi_select" && Array.isArray(rawVal)) {
        return (
          <div className="flex flex-wrap gap-1">
            {rawVal.map((id) => {
              const opt = cf.options.find((o) => o.id === id);
              return (
                <span
                  key={String(id)}
                  className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[11px]"
                >
                  {opt?.label || String(id)}
                </span>
              );
            })}
          </div>
        );
      }
      return (
        <span className="text-xs text-[#48484a] line-clamp-1 max-w-[180px]">
          {String(rawVal)}
        </span>
      );
    }

    return <span className="text-xs text-[#aeaeb2]">—</span>;
  }

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#86868b]">
            {workspace?.name || "Workspace"} / {list.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            {list.name}
            <HelpTip label="Bảng tiến độ">Nhấn vào một dòng để mở chi tiết. Đổi trạng thái ngay trên bảng để lưu nhanh. Dùng Cột để chọn thông tin hiển thị hoặc Import để nhập nhiều mục từ bảng tính.</HelpTip>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isTimelineView && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <ActionTip
                  label="Copy full tiến độ"
                  description="Copy toàn bộ nội dung học, checklist, custom fields và lịch sử các buổi học của bảng này dưới dạng Markdown."
                >
                  <button
                    onClick={() => copyProgressScope("full", {})}
                    disabled={loadingScopeKey === "full"}
                    className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
                  >
                    {copiedScopeKey === "full" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#34c759]" />
                        Đã copy full tiến độ
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#5856d6]" />
                        {loadingScopeKey === "full" ? "Đang tổng hợp..." : "Copy full tiến độ"}
                      </>
                    )}
                  </button>
                </ActionTip>
                <ActionTip
                  label="Xem trước tiến độ"
                  description="Mở hộp thoại xem trước toàn bộ nội dung bảng tiến độ trước khi copy."
                >
                  <button
                    onClick={() =>
                      openProgressPreview("full", `${list.name} (Full tiến độ)`, {})
                    }
                    disabled={loadingScopeKey === "full"}
                    className="ios-press rounded-xl bg-white border border-black/[0.08] px-2.5 py-2 text-xs font-medium text-[#6e6e73] shadow-xs hover:bg-[#f5f5f7]"
                  >
                    Xem
                  </button>
                </ActionTip>
              </div>
              <ActionTip
                label="Cập nhật thành phần (AI)"
                description="Lấy Prompt AI để thêm, sửa, đổi tên, di chuyển Giai đoạn & Nội dung học, tạo tối thiểu 5 checklist khung (Lý thuyết, Phỏng vấn, Bài tập)."
              >
                <button
                  onClick={() => setAiUpdateMode("structure")}
                  className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff]/12 px-3 py-2 text-xs font-semibold text-[#007aff] hover:bg-[#007aff]/20"
                >
                  <Blocks className="h-3.5 w-3.5" />
                  Cập nhật thành phần
                </button>
              </ActionTip>
              <ActionTip
                label="Học tiếp & Cập nhật tiến độ (AI)"
                description="Copy Prompt Học tiếp (dán 1 lần vào chat mới) hoặc Kết thúc buổi dự phòng, rồi dán JSON AI trả về để cập nhật Thành thạo, Trạng thái, Checklist & Ngày ôn."
              >
                <button
                  onClick={() => setAiUpdateMode("progress")}
                  className="ios-press flex items-center gap-1.5 rounded-xl bg-[#5856d6]/12 px-3 py-2 text-xs font-semibold text-[#5856d6] hover:bg-[#5856d6]/20"
                >
                  <Bot className="h-3.5 w-3.5" />
                  Cập nhật tiến độ
                </button>
              </ActionTip>
            </>
          )}
          <ActionTip
            label="Import từ bảng tính"
            description="Dán hoặc tải dữ liệu từ Google Sheets / Excel / CSV để nhập hàng loạt bài học vào bảng."
          >
            <button
              onClick={() => setShowImportModal(true)}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#34c759]" />
              Import
            </button>
          </ActionTip>
          <ActionTip
            label="Export CSV"
            description="Tải toàn bộ dữ liệu bảng hiện tại xuống thành file .csv để sao lưu hoặc mở bằng Excel."
          >
            <a
              href={`/api/export/csv?listId=${list._id}`}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7]"
            >
              <Download className="h-3.5 w-3.5 text-[#007aff]" />
              Export CSV
            </a>
          </ActionTip>
          <ActionTip
            label="Thêm Task mới"
            description="Tạo thủ công một nội dung học / task mới và chọn giai đoạn, trạng thái, checklist ban đầu."
          >
            <button
              onClick={() => setShowNewTask(true)}
              className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6]"
            >
              <Plus className="h-4 w-4" />
              Thêm Task
            </button>
          </ActionTip>
        </div>
      </div>

      {/* View Switcher & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/[0.05] p-1">
          {views.map((v) => (
            <button
              key={v._id}
              onClick={() => setActiveViewId(v._id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                v._id === activeView?._id
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73] hover:text-[#1d1d1f]"
              }`}
            >
              {v.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionTip
            label="Lọc theo trạng thái"
            description="Chỉ hiển thị các bài học đang ở trạng thái bạn chọn (Chưa học, Đang học, Ôn tập, Hoàn thành...)."
          >
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-[#1d1d1f]"
            >
              <option value="">Tất cả trạng thái</option>
              {statuses.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </ActionTip>

          <ActionTip
            label="Hiện mục đã lưu trữ"
            description="Bật/tắt hiển thị các bài học đã được lưu trữ (ẩn khỏi bảng chính nhưng vẫn giữ lịch sử)."
          >
            <button
              onClick={() => setShowArchived((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium flex items-center gap-1 ${
                showArchived
                  ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff]"
                  : "border-black/[0.08] bg-white text-[#6e6e73]"
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              {showArchived ? "Đang hiện lưu trữ" : "Lưu trữ"}
            </button>
          </ActionTip>

          <ActionTip
            label="Thêm Giai đoạn / Nhóm"
            description="Tạo một nhóm mới (ví dụ: Method, C# Core, OOP) để phân loại các bài học trong bảng."
          >
            <button
              onClick={() => setShowGroupInput((v) => !v)}
              className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#86868b]" />
              + Nhóm
            </button>
          </ActionTip>

          <ActionTip
            label="Quản lý Custom Fields"
            description="Tạo hoặc chỉnh sửa các cột dữ liệu tùy chỉnh riêng cho bảng này (chữ, số, chọn một/nhiều, ngày)."
          >
            <button
              onClick={() => setShowCustomFieldsModal(true)}
              className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#86868b]" />
              Custom Fields
            </button>
          </ActionTip>

          {activeView && (
            <ActionTip
              label="Ẩn / Hiện cột"
              description="Chọn những cột thông tin nào được hiển thị trên bảng (Thành thạo, Trạng thái, Checklist, Ngày ôn...)."
            >
              <button
                onClick={() => setShowColumnsModal(true)}
                className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
              >
                <Columns3 className="h-3.5 w-3.5 text-[#86868b]" />
                Cột ({visibleColumns.length})
              </button>
            </ActionTip>
          )}
        </div>
      </div>

      {showGroupInput && (
        <form
          onSubmit={handleCreateGroup}
          className="mac-card rounded-2xl p-3 flex items-center gap-2 max-w-md"
        >
          <input
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="Tên nhóm / giai đoạn mới (vd: OOP, Collection)..."
            className="flex-1 rounded-xl bg-[#f5f5f7] px-3 py-1.5 text-xs focus:outline-none"
            autoFocus
          />
          <button
            type="submit"
            className="rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white"
          >
            Tạo nhóm
          </button>
        </form>
      )}

      {/* Stats strip & Quick Filters for Media Catalog / Timeline */}
      {(hasMediaCatalogFields || isTimelineView) && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter("")}
              className={`rounded-2xl border px-3.5 py-2 text-left transition ${
                statusFilter === ""
                  ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff] dark:text-[#60a5fa]"
                  : "border-black/[0.06] dark:border-white/[0.08] bg-[#f5f5f7]/60 dark:bg-white/[0.04] text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]"
              }`}
            >
              <div className="text-[11px] opacity-75">Tổng tác phẩm</div>
              <div className="text-lg font-bold tabular-nums leading-tight">{tasks.length}</div>
            </button>
            {statuses.map((s) => {
              const count = statusCounts.get(s._id) ?? 0;
              const active = statusFilter === s._id;
              return (
                <button
                  key={s._id}
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === s._id ? "" : s._id))}
                  className={`rounded-2xl border px-3.5 py-2 text-left transition ${
                    active
                      ? "shadow-xs"
                      : "border-black/[0.06] dark:border-white/[0.08] bg-[#f5f5f7]/60 dark:bg-white/[0.04] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]"
                  }`}
                  style={
                    active
                      ? { borderColor: s.color, backgroundColor: `${s.color}1A`, color: s.color }
                      : undefined
                  }
                >
                  <div className="text-[11px] text-[#6e6e73] dark:text-[#9aa0a6]" style={active ? { color: s.color } : undefined}>
                    {s.name}
                  </div>
                  <div className="text-lg font-bold tabular-nums leading-tight" style={{ color: s.color }}>
                    {count}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tác phẩm, phong cách, quốc gia..."
              className="w-full sm:w-64 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-white/[0.08] px-3 py-1.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3] placeholder:text-[#86868b] focus:outline-none focus:border-[#007aff]"
            />
            {filterableCfKeys.map((key) => {
              const cf = cfMap.get(key)!;
              return (
                <select
                  key={key}
                  aria-label={`Lọc theo ${cf.name}`}
                  value={cfFilters[key] ?? ""}
                  onChange={(e) =>
                    setCfFilters((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-white/[0.08] px-2.5 py-1.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3]"
                >
                  <option value="">{cf.name}: Tất cả</option>
                  {cf.options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              );
            })}
            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setSearchQuery("");
                  setCfFilters({});
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-black/[0.04] dark:bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-[#6e6e73] dark:text-[#b0b5bc] hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
              >
                <X className="h-3 w-3" />
                Xóa lọc ({filteredTasks.length}/{tasks.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Timeline View or Grouped Sections Table */}
      {isTimelineView ? (
        <MediaTimelineView
          tasks={filteredTasks}
          allTasks={tasks}
          groups={groups}
          statuses={statuses}
          customFields={customFields}
          onStatusChange={handleQuickStatusChange}
        />
      ) : (
      <div className="space-y-4">
        {groupedSections.map((section) => {
          const secKey = section.group?._id || "__ungrouped";
          const collapsed = collapsedGroups[secKey] ?? false;
          return (
            <div key={secKey} className="mac-card rounded-3xl overflow-hidden">
              <div className="flex w-full items-center justify-between gap-2 bg-[#f5f5f7]/60 dark:bg-white/[0.04] px-5 py-3 border-b border-black/[0.05] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((p) => ({ ...p, [secKey]: !collapsed }))
                  }
                  className="flex flex-1 items-center gap-2 text-left min-w-0"
                >
                  {collapsed ? (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#86868b]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#86868b]" />
                  )}
                  <span className="truncate text-sm font-semibold text-[#1d1d1f]">
                    {section.group ? section.group.name : "Chưa phân nhóm"}
                  </span>
                  <span className="rounded-full bg-black/[0.06] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#6e6e73]">
                    {section.items.length}
                  </span>
                </button>
                {section.group && section.items.length > 0 && (
                  <button
                    type="button"
                    disabled={loadingScopeKey === `group:${section.group._id}`}
                    onClick={() =>
                      copyProgressScope(`group:${section.group!._id}`, {
                        groupIds: [section.group!._id],
                        scopeLabel: section.group!.name,
                      })
                    }
                    className="ios-press shrink-0 inline-flex items-center gap-1 rounded-lg border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] dark:hover:bg-white/[0.12] disabled:opacity-50"
                    title={`Copy tiến độ của nhóm "${section.group.name}"`}
                  >
                    {copiedScopeKey === `group:${section.group._id}` ? (
                      <>
                        <Check className="h-3 w-3 text-[#34c759]" />
                        Đã copy
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-[#5856d6]" />
                        {loadingScopeKey === `group:${section.group._id}`
                          ? "Đang copy..."
                          : "Copy nhóm"}
                      </>
                    )}
                  </button>
                )}
              </div>

              {!collapsed && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.05] text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                        {visibleColumns.map((col) => (
                          <th key={col.fieldKey} className="px-3.5 py-2.5 whitespace-nowrap">
                            {getColumnHeader(col.fieldKey)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {section.items.map((task) => (
                        <tr
                          key={task._id}
                          onMouseEnter={() => router.prefetch(`/tasks/${task._id}`)}
                          onClick={() => router.push(`/tasks/${task._id}`)}
                          className="group/row cursor-pointer transition hover:bg-[#007aff]/[0.03]"
                        >
                          {visibleColumns.map((col) => (
                            <td
                              key={col.fieldKey}
                              className="px-3.5 py-2.5 text-sm align-middle"
                            >
                              {renderCell(task, col.fieldKey)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {section.items.length === 0 && (
                        <tr>
                          <td
                            colSpan={Math.max(1, visibleColumns.length)}
                            className="px-4 py-6 text-center text-xs text-[#86868b]"
                          >
                            Chưa có nội dung nào trong nhóm này.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}

        {groupedSections.length === 0 && (
          <div className="mac-card rounded-3xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#1d1d1f]">
              List &ldquo;{list.name}&rdquo; chưa có task nào
            </p>
            <p className="text-xs text-[#86868b]">
              Bấm &ldquo;+ Thêm Task&rdquo; hoặc &ldquo;Import&rdquo; để dán trực tiếp bảng từ Google Sheets.
            </p>
          </div>
        )}
      </div>
      )}

      {showNewTask && (
        <NewTaskModal
          workspaceId={list.workspaceId}
          listId={list._id}
          groups={groups}
          statuses={statuses}
          masteryLevels={masteryLevels}
          onClose={() => setShowNewTask(false)}
          onCreated={() => loadListData(true)}
        />
      )}

      {aiUpdateMode !== null && (
        <AiUpdateModal
          listId={list._id}
          initialMode={aiUpdateMode}
          groups={groups}
          tasks={tasks}
          onClose={() => setAiUpdateMode(null)}
          onApplied={() => loadListData(true)}
        />
      )}

      {showColumnsModal && activeView && (
        <ViewColumnsModal
          listId={list._id}
          activeView={activeView}
          customFields={customFields}
          onClose={() => setShowColumnsModal(false)}
          onSaved={(newViewId) => {
            if (newViewId) setActiveViewId(newViewId);
            loadListData(true);
          }}
        />
      )}

      {showCustomFieldsModal && (
        <CustomFieldModal
          listId={list._id}
          existingFields={customFields}
          onClose={() => setShowCustomFieldsModal(false)}
          onUpdated={() => loadListData(true)}
        />
      )}

      {showImportModal && (
        <ImportWizardModal
          listId={list._id}
          workspaceName={workspace?.name || "Workspace"}
          listName={list.name}
          groups={groups}
          statuses={statuses}
          customFields={customFields}
          onClose={() => setShowImportModal(false)}
          onImported={() => loadListData(true)}
        />
      )}

      {progressReportModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl mac-card rounded-3xl p-6 max-h-[88vh] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  Tiến độ — {progressReportModal.title}
                </h2>
                <p className="text-xs text-[#86868b]">
                  Bao gồm nội dung, checklist, custom fields và lịch sử các buổi học liên quan
                </p>
              </div>
              <button
                onClick={() => setProgressReportModal(null)}
                className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              readOnly
              value={progressReportModal.markdown}
              rows={16}
              onClick={(e) => e.currentTarget.select()}
              className="w-full flex-1 rounded-2xl border border-black/10 bg-[#f5f5f7] p-3.5 font-mono text-xs text-[#1d1d1f] focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setProgressReportModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-[#6e6e73] hover:bg-black/5"
              >
                Đóng
              </button>
              <button
                onClick={async () => {
                  const ok = await copyTextToClipboard(
                    progressReportModal.markdown
                  );
                  if (ok) {
                    setCopiedScopeKey("full");
                    setTimeout(() => {
                      setCopiedScopeKey((curr) =>
                        curr === "full" ? null : curr
                      );
                    }, 2200);
                    setProgressReportModal(null);
                  }
                }}
                className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white hover:bg-[#0066d6]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy toàn bộ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
