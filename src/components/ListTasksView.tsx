"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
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
import { DailyBoard } from "./DailyBoard";
import { NewTaskModal } from "./NewTaskModal";
import { ViewColumnsModal } from "./ViewColumnsModal";
import { CustomFieldModal } from "./CustomFieldModal";
import { ImportWizardModal } from "./ImportWizardModal";
import { AiUpdateModal } from "./AiUpdateModal";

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
  const [showAiUpdateModal, setShowAiUpdateModal] = useState(false);
  const [copyingProgress, setCopyingProgress] = useState(false);
  const [copiedProgress, setCopiedProgress] = useState(false);
  const [progressReportModal, setProgressReportModal] = useState<string | null>(
    null
  );

  async function handleCopyFullProgress() {
    if (!list) return;
    setCopyingProgress(true);
    try {
      const res = await fetch(`/api/export/summary?listId=${list._id}`);
      const data = await res.json();
      if (!res.ok) return;
      const text = data.markdown as string;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedProgress(true);
        setTimeout(() => setCopiedProgress(false), 2200);
      } catch {
        setProgressReportModal(text);
      }
    } finally {
      setCopyingProgress(false);
    }
  }

  async function handleOpenProgressPreview() {
    if (!list) return;
    setCopyingProgress(true);
    try {
      const res = await fetch(`/api/export/summary?listId=${list._id}`);
      const data = await res.json();
      if (res.ok) {
        setProgressReportModal(data.markdown as string);
      }
    } finally {
      setCopyingProgress(false);
    }
  }

  const loadListData = useCallback(async () => {
    const res = await fetch(
      `/api/lists/${listId}/bundle?includeArchived=${showArchived}`
    );
    if (!res.ok) return;
    const bundle = await res.json();
    setList(bundle.list as ListDTO);
    setGroups(bundle.groups || []);
    setStatuses(bundle.statuses || []);
    setTasks(bundle.tasks || []);
    setCustomFields(bundle.customFields || []);
    const loadedViews = (bundle.views || []) as ListViewDTO[];
    setViews(loadedViews);
    setActiveViewId((prev) => {
      if (prev && loadedViews.some((v) => v._id === prev)) return prev;
      if (loadedViews.length === 0) return "";
      const def = loadedViews.find((v) => v.isDefault) || loadedViews[0];
      return def._id;
    });
  }, [listId, showArchived]);

  useEffect(() => {
    loadListData();
  }, [loadListData]);

  const shellList = lists.find((l) => l._id === listId);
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

  const filteredTasks = statusFilter
    ? tasks.filter((t) => t.statusId === statusFilter)
    : tasks;

  const groupedSections: Array<{
    group: GroupDTO | null;
    items: TaskDTO[];
  }> = [
    ...groups.map((g) => ({
      group: g,
      items: filteredTasks.filter((t) => t.groupId === g._id),
    })),
    {
      group: null,
      items: filteredTasks.filter(
        (t) => !t.groupId || !groupMap.has(t.groupId)
      ),
    },
  ].filter((sec) => sec.group !== null || sec.items.length > 0);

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
      return;
    }
    loadListData();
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
      return (
        <div className="font-medium text-[#1d1d1f] flex items-center gap-2 min-w-[170px]">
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
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopyFullProgress}
            disabled={copyingProgress}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
            title="Copy toàn bộ nội dung, checklist, custom fields và lịch sử buổi học của bảng này"
          >
            {copiedProgress ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#34c759]" />
                Đã copy full tiến độ
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#5856d6]" />
                {copyingProgress ? "Đang tổng hợp..." : "Copy full tiến độ"}
              </>
            )}
          </button>
          <button
            onClick={handleOpenProgressPreview}
            disabled={copyingProgress}
            className="ios-press rounded-xl bg-white border border-black/[0.08] px-2.5 py-2 text-xs font-medium text-[#6e6e73] shadow-xs hover:bg-[#f5f5f7]"
            title="Xem trước toàn bộ nội dung bảng tiến độ trước khi copy"
          >
            Xem
          </button>
          <button
            onClick={() => setShowAiUpdateModal(true)}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-[#5856d6]/12 px-3 py-2 text-xs font-semibold text-[#5856d6] hover:bg-[#5856d6]/20"
            title="Copy Prompt chuẩn cho AI thứ 3 và dán JSON để tự cập nhật tiến độ"
          >
            <Bot className="h-3.5 w-3.5" />
            Cập nhật bằng AI
          </button>
          <button
            onClick={() => setShowImportModal(true)}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#34c759]" />
            Import
          </button>
          <a
            href={`/api/export/csv?listId=${list._id}`}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7]"
          >
            <Download className="h-3.5 w-3.5 text-[#007aff]" />
            Export CSV
          </a>
          <button
            onClick={() => setShowNewTask(true)}
            className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6]"
          >
            <Plus className="h-4 w-4" />
            Thêm Task
          </button>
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

          <button
            onClick={() => setShowGroupInput((v) => !v)}
            className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#86868b]" />
            + Nhóm
          </button>

          <button
            onClick={() => setShowCustomFieldsModal(true)}
            className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#86868b]" />
            Custom Fields
          </button>

          {activeView && (
            <button
              onClick={() => setShowColumnsModal(true)}
              className="rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] flex items-center gap-1 hover:bg-[#f5f5f7]"
            >
              <Columns3 className="h-3.5 w-3.5 text-[#86868b]" />
              Cột ({visibleColumns.length})
            </button>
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

      {/* Grouped Sections Table */}
      <div className="space-y-4">
        {groupedSections.map((section) => {
          const secKey = section.group?._id || "__ungrouped";
          const collapsed = collapsedGroups[secKey] ?? false;
          return (
            <div key={secKey} className="mac-card rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setCollapsedGroups((p) => ({ ...p, [secKey]: !collapsed }))
                }
                className="flex w-full items-center justify-between bg-[#f5f5f7]/60 px-5 py-3 text-left border-b border-black/[0.05]"
              >
                <div className="flex items-center gap-2">
                  {collapsed ? (
                    <ChevronRight className="h-4 w-4 text-[#86868b]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#86868b]" />
                  )}
                  <span className="text-sm font-semibold text-[#1d1d1f]">
                    {section.group ? section.group.name : "Chưa phân nhóm"}
                  </span>
                  <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#6e6e73]">
                    {section.items.length}
                  </span>
                </div>
              </button>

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
                          className="cursor-pointer transition hover:bg-[#007aff]/[0.03]"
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

      {showNewTask && (
        <NewTaskModal
          workspaceId={list.workspaceId}
          listId={list._id}
          groups={groups}
          statuses={statuses}
          masteryLevels={masteryLevels}
          onClose={() => setShowNewTask(false)}
          onCreated={loadListData}
        />
      )}

      {showAiUpdateModal && (
        <AiUpdateModal
          listId={list._id}
          onClose={() => setShowAiUpdateModal(false)}
          onApplied={loadListData}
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
            loadListData();
          }}
        />
      )}

      {showCustomFieldsModal && (
        <CustomFieldModal
          listId={list._id}
          existingFields={customFields}
          onClose={() => setShowCustomFieldsModal(false)}
          onUpdated={loadListData}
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
          onImported={loadListData}
        />
      )}

      {progressReportModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl mac-card rounded-3xl p-6 max-h-[88vh] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  Full thông tin bảng tiến độ — {list.name}
                </h2>
                <p className="text-xs text-[#86868b]">
                  Bao gồm toàn bộ nhóm, task, checklist, custom fields và lịch sử các buổi học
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
              value={progressReportModal}
              rows={16}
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
                  await navigator.clipboard.writeText(progressReportModal);
                  setCopiedProgress(true);
                  setTimeout(() => setCopiedProgress(false), 2200);
                  setProgressReportModal(null);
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
