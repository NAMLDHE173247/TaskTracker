"use client";

import type { TasksProgressSummary } from "@/lib/domain/progress";

function buildTooltip(summary: TasksProgressSummary): string {
  const parts = summary.segments
    .filter((s) => s.count > 0)
    .map((s) => `${s.name}: ${s.count}`);
  return parts.length > 0
    ? `Hoàn thành ${summary.doneCount}/${summary.total} (${summary.completionPercent}%) — ${parts.join(" · ")}`
    : "Chưa có mục nào";
}

export function SegmentedProgressTrack({
  summary,
  heightClass = "h-2.5",
  className = "",
  ariaLabel,
}: {
  summary: TasksProgressSummary;
  heightClass?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={ariaLabel || "Tiến độ hoàn thành"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={summary.completionPercent}
      title={buildTooltip(summary)}
      className={`flex w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1] ${heightClass} ${className}`}
    >
      {summary.filledSegments.map((seg) => (
        <div
          key={seg.statusId ?? "__unassigned"}
          className="h-full first:rounded-l-full last:rounded-r-full transition-[width] duration-300 ease-out"
          style={{
            width: `${seg.widthPercent}%`,
            backgroundColor: seg.color,
            opacity: seg.category === "paused" ? 0.55 : 1,
          }}
        />
      ))}
    </div>
  );
}

export function ListProgressBar({
  summary,
  statusFilter,
  onToggleStatus,
  compact = false,
}: {
  summary: TasksProgressSummary;
  statusFilter: string;
  onToggleStatus: (statusId: string) => void;
  compact?: boolean;
}) {
  if (summary.total === 0) return null;

  const isAllDone = summary.completionPercent === 100;

  if (compact) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03] px-3.5 py-2">
        <span className="shrink-0 text-[11px] font-medium text-[#6e6e73] dark:text-[#9aa0a6]">
          Tiến trình
        </span>
        <SegmentedProgressTrack
          summary={summary}
          heightClass="h-2"
          ariaLabel={`Tiến trình hoàn thành ${summary.completionPercent}%`}
        />
        <span
          className={`shrink-0 text-xs font-semibold tabular-nums whitespace-nowrap ${
            isAllDone
              ? "text-[#10b981]"
              : "text-[#1d1d1f] dark:text-[#e3e3e3]"
          }`}
        >
          {summary.doneCount}/{summary.total} ({summary.completionPercent}%)
        </span>
      </div>
    );
  }

  const visibleLegend = summary.segments.filter(
    (s) => s.count > 0 || s.category === "done"
  );

  return (
    <div className="mac-card rounded-3xl px-5 py-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
            Tiến trình
          </span>
          <span
            className={`text-lg font-bold tabular-nums leading-none ${
              isAllDone
                ? "text-[#10b981]"
                : "text-[#1d1d1f] dark:text-[#e3e3e3]"
            }`}
          >
            {summary.completionPercent}%
          </span>
          <span className="text-xs text-[#6e6e73] dark:text-[#9aa0a6] tabular-nums">
            {summary.doneCount}/{summary.total} hoàn thành
            {summary.inProgressCount > 0 && (
              <> · {summary.inProgressCount} đang thực hiện</>
            )}
          </span>
        </div>

        {summary.checklist.total > 0 && (
          <div className="flex items-center gap-2 text-xs text-[#6e6e73] dark:text-[#9aa0a6] tabular-nums">
            <span>Checklist</span>
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
              <div
                className="h-full rounded-full bg-[#007aff] transition-[width] duration-300 ease-out"
                style={{ width: `${summary.checklist.percent}%` }}
              />
            </div>
            <span className="font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
              {summary.checklist.completed}/{summary.checklist.total}
            </span>
          </div>
        )}
      </div>

      <SegmentedProgressTrack
        summary={summary}
        heightClass="h-2.5"
        ariaLabel={`Tiến trình hoàn thành ${summary.completionPercent}% (${summary.doneCount}/${summary.total})`}
      />

      {visibleLegend.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {visibleLegend.map((seg) => {
            const clickable = Boolean(seg.statusId);
            const active = clickable && statusFilter === seg.statusId;
            return (
              <button
                key={seg.statusId ?? "__unassigned"}
                type="button"
                disabled={!clickable}
                onClick={() => {
                  if (seg.statusId) onToggleStatus(seg.statusId);
                }}
                title={
                  clickable
                    ? active
                      ? `Bỏ lọc "${seg.name}"`
                      : `Lọc theo "${seg.name}"`
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  clickable ? "cursor-pointer" : "cursor-default"
                } ${
                  active
                    ? "shadow-xs"
                    : "bg-black/[0.035] dark:bg-white/[0.06] text-[#48484a] dark:text-[#b0b5bc] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
                }`}
                style={
                  active
                    ? {
                        backgroundColor: `${seg.color}1F`,
                        color: seg.color,
                        boxShadow: `inset 0 0 0 1px ${seg.color}`,
                      }
                    : undefined
                }
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: seg.color,
                    opacity: seg.category === "paused" ? 0.55 : 1,
                  }}
                />
                <span>{seg.name}</span>
                <span className="tabular-nums opacity-75">{seg.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GroupProgressMeter({
  summary,
  groupName,
}: {
  summary: TasksProgressSummary;
  groupName: string;
}) {
  if (summary.total === 0) return null;
  const isAllDone = summary.completionPercent === 100;

  return (
    <div
      className="hidden sm:flex items-center gap-2 shrink-0"
      title={buildTooltip(summary)}
    >
      <SegmentedProgressTrack
        summary={summary}
        heightClass="h-1.5"
        className="w-20 md:w-28"
        ariaLabel={`Tiến trình nhóm ${groupName}: ${summary.completionPercent}%`}
      />
      <span
        className={`text-[11px] font-medium tabular-nums whitespace-nowrap ${
          isAllDone ? "text-[#10b981]" : "text-[#6e6e73] dark:text-[#9aa0a6]"
        }`}
      >
        {summary.doneCount}/{summary.total} · {summary.completionPercent}%
      </span>
    </div>
  );
}
