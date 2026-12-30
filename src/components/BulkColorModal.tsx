"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Palette, RotateCcw, Search, X } from "lucide-react";
import {
  CALENDAR_COLOR_PRESETS,
  getCalendarColorVars,
  resolveEventColor,
  type CalendarColorId,
  type CalendarColorMode,
} from "@/lib/domain/calendar-colors";

export interface BulkColorTaskItem {
  taskId: string;
  title: string;
  timeLabel?: string;
}

export function BulkColorModal({
  tasks,
  colorMode,
  taskColors,
  onApplyBulk,
  onSetSingle,
  onResetAll,
  onClose,
}: {
  tasks: BulkColorTaskItem[];
  colorMode: CalendarColorMode;
  taskColors: Record<string, CalendarColorId>;
  onApplyBulk: (taskIds: string[], color: CalendarColorId | null) => void;
  onSetSingle: (taskId: string, color: CalendarColorId | null) => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [tasks, query]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredTasks.length > 0 &&
    filteredTasks.every((t) => selectedSet.has(t.taskId));

  function toggleTask(taskId: string) {
    setSelectedIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  }

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      const removeSet = new Set(filteredTasks.map((t) => t.taskId));
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const t of filteredTasks) next.add(t.taskId);
      setSelectedIds(Array.from(next));
    }
  }

  function applyToSelected(color: CalendarColorId | null) {
    if (selectedIds.length === 0) return;
    onApplyBulk(selectedIds, color);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gán màu hàng loạt cho ô lịch"
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202124] shadow-[0_24px_64px_rgba(0,0,0,0.3)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.7)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.09] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#007aff] dark:text-[#8ab4f8]" />
            <h2 className="text-sm font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
              Gán màu hàng loạt
            </h2>
            <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#9aa0a6] tabular-nums">
              {tasks.length} việc
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Select Controls */}
        <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] dark:border-white/[0.08] px-5 py-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên việc..."
              className="w-full rounded-lg border border-black/[0.1] dark:border-white/[0.14] bg-[#f5f5f7] dark:bg-[#17181a] py-1.5 pl-8 pr-2.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3] placeholder:text-[#86868b] focus:border-[#007aff] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            className="rounded-lg border border-black/[0.1] dark:border-white/[0.14] px-2.5 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
          >
            {allFilteredSelected ? "Bỏ chọn" : "Chọn tất cả"}
          </button>
          {Object.keys(taskColors).length > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] dark:border-white/[0.14] px-2.5 py-1.5 text-xs font-medium text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
            >
              <RotateCcw className="h-3 w-3" />
              Đặt lại
            </button>
          )}
        </div>

        {/* Bulk Color Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f8f9fa] dark:bg-[#18191b] border-b border-black/[0.06] dark:border-white/[0.08] px-5 py-2.5">
          <span className="text-xs font-medium text-[#6e6e73] dark:text-[#9aa0a6] tabular-nums">
            {selectedIds.length > 0
              ? `Áp dụng cho ${selectedIds.length} việc đã chọn:`
              : "Chọn nhiều việc bên dưới rồi bấm ô màu:"}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {CALENDAR_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => applyToSelected(preset.id)}
                title={`Đổi ${selectedIds.length} việc sang ${preset.label}`}
                aria-label={preset.label}
                className="cal-event-tinted flex h-7 w-7 items-center justify-center rounded-lg border transition hover:scale-105 disabled:opacity-35 disabled:hover:scale-100"
                style={getCalendarColorVars(preset) as React.CSSProperties}
              >
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: preset.swatch }}
                />
              </button>
            ))}
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => applyToSelected(null)}
              className="rounded-lg border border-black/[0.1] dark:border-white/[0.14] px-2 py-1 text-[11px] font-medium text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-35"
            >
              Tự động
            </button>
          </div>
        </div>

        {/* Tasks List */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {filteredTasks.map((task) => {
            const checked = selectedSet.has(task.taskId);
            const currentPreset = resolveEventColor(
              task.taskId,
              colorMode,
              taskColors
            );
            const hasOverride = Boolean(taskColors[task.taskId]);

            return (
              <div
                key={task.taskId}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition ${
                  checked
                    ? "bg-[#007aff]/[0.08] dark:bg-[#8ab4f8]/[0.1]"
                    : "hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleTask(task.taskId)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                      checked
                        ? "border-[#007aff] bg-[#007aff] text-white"
                        : "border-black/25 dark:border-white/25"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span
                    className="cal-event-tinted inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium min-w-0"
                    style={getCalendarColorVars(currentPreset) as React.CSSProperties}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: currentPreset.swatch }}
                    />
                    <span className="truncate">{task.title}</span>
                  </span>
                  {task.timeLabel && (
                    <span className="hidden sm:inline shrink-0 text-[11px] text-[#86868b] tabular-nums">
                      {task.timeLabel}
                    </span>
                  )}
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  {CALENDAR_COLOR_PRESETS.map((preset) => {
                    const active = taskColors[task.taskId] === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={`${task.title} → ${preset.label}`}
                        aria-label={`${task.title} → ${preset.label}`}
                        onClick={() =>
                          onSetSingle(task.taskId, active ? null : preset.id)
                        }
                        className={`h-4 w-4 rounded-full transition hover:scale-125 ${
                          active
                            ? "ring-2 ring-offset-1 ring-[#007aff] dark:ring-offset-[#202124]"
                            : "opacity-55 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: preset.swatch }}
                      />
                    );
                  })}
                  {hasOverride && (
                    <span className="ml-0.5 text-[10px] text-[#86868b]" title="Đang dùng màu riêng">
                      •
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {filteredTasks.length === 0 && (
            <p className="py-8 text-center text-xs text-[#86868b]">
              Không tìm thấy công việc phù hợp.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-black/[0.07] dark:border-white/[0.09] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#0b57d0] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0842a0]"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
