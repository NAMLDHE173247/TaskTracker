"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Edit3, Plus } from "lucide-react";
import type { DailyOccurrenceDTO } from "@/types/tracker";

export type CalendarGranularity = "day" | "4days" | "week" | "month" | "year";
export type CalendarFontSize = "sm" | "md" | "lg" | "xl";

const FONT_SIZE_CONFIG: Record<
  CalendarFontSize,
  {
    hourHeight: number;
    eventText: string;
    eventSubText: string;
    monthText: string;
    gutterText: string;
  }
> = {
  sm: {
    hourHeight: 50,
    eventText: "text-[11px]",
    eventSubText: "text-[10px]",
    monthText: "text-[10px]",
    gutterText: "text-[10px]",
  },
  md: {
    hourHeight: 56,
    eventText: "text-[12px]",
    eventSubText: "text-[10.5px]",
    monthText: "text-[11.5px]",
    gutterText: "text-[10.5px]",
  },
  lg: {
    hourHeight: 64,
    eventText: "text-[13.5px]",
    eventSubText: "text-[11.5px]",
    monthText: "text-[12.5px]",
    gutterText: "text-[11px]",
  },
  xl: {
    hourHeight: 72,
    eventText: "text-[15px]",
    eventSubText: "text-[12.5px]",
    monthText: "text-[13.5px]",
    gutterText: "text-[12px]",
  },
};

export interface DailyDayPayload {
  date: string;
  today: string;
  mode: "past" | "today" | "future";
  occurrences: DailyOccurrenceDTO[];
  pendingTaskIds: string[];
  missedEligibleTasks: Array<{
    _id: string;
    title: string;
    workspaceId: string;
    listId: string;
  }>;
  plannedTasks: Array<{
    taskId: string;
    title: string;
    notes: string;
    workspaceName: string;
    listName: string;
    startTime: string | null;
    endTime: string | null;
    frequency: string;
    checklistCount: number;
  }>;
  summary: { completedCount: number; totalCount: number };
}

interface GridEvent {
  id: string;
  taskId: string;
  title: string;
  startTime: string | null;
  endTime: string | null;
  isCompleted: boolean;
  isPlanned?: boolean;
  isDeclined?: boolean;
  occurrence?: DailyOccurrenceDTO;
}

interface PositionedEvent extends GridEvent {
  startM: number;
  endM: number;
  col: number;
  totalCols: number;
}

const START_HOUR = 0;
const END_HOUR = 24;
const WEEKDAY_SUN_FIRST = [
  "CN",
  "THỨ 2",
  "THỨ 3",
  "THỨ 4",
  "THỨ 5",
  "THỨ 6",
  "THỨ 7",
];

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoDate(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function formatShortTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0
    ? `${h12}${period}`
    : `${h12}:${String(m).padStart(2, "0")}${period}`;
}

function getVietnamNowMinutes(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function buildEventsForDay(
  day: DailyDayPayload | undefined,
  showDeclined: boolean,
  showCompleted: boolean
): GridEvent[] {
  if (!day) return [];
  const events: GridEvent[] = [];

  for (const occ of day.occurrences || []) {
    if (!showCompleted && occ.isCompleted) continue;
    events.push({
      id: occ._id,
      taskId: occ.taskId,
      title: occ.taskSnapshot.title,
      startTime: occ.taskSnapshot.startTime,
      endTime: occ.taskSnapshot.endTime,
      isCompleted: occ.isCompleted,
      occurrence: occ,
    });
  }

  if (day.mode === "future") {
    for (const pt of day.plannedTasks || []) {
      events.push({
        id: `plan-${day.date}-${pt.taskId}`,
        taskId: pt.taskId,
        title: pt.title,
        startTime: pt.startTime,
        endTime: pt.endTime,
        isCompleted: false,
        isPlanned: true,
      });
    }
  }

  if (showDeclined && day.mode === "past") {
    for (const mt of day.missedEligibleTasks || []) {
      events.push({
        id: `missed-${day.date}-${mt._id}`,
        taskId: mt._id,
        title: mt.title,
        startTime: null,
        endTime: null,
        isCompleted: false,
        isDeclined: true,
      });
    }
  }

  return events;
}

/**
 * Assigns non-overlapping column indices to concurrent events so overlapping
 * blocks (e.g. 8:00-8:30 and 8:05-9:05) render side-by-side like Google Calendar.
 */
function layoutTimedEvents(events: GridEvent[]): PositionedEvent[] {
  const items = events
    .filter((e) => Boolean(e.startTime))
    .map((e) => {
      const startM = toMinutes(e.startTime!);
      const endM = e.endTime
        ? Math.max(toMinutes(e.endTime), startM + 25)
        : startM + 35;
      return { ...e, startM, endM };
    })
    .sort((a, b) => a.startM - b.startM || b.endM - a.endM);

  const positioned: PositionedEvent[] = [];
  let cluster: Array<(typeof items)[number] & { col: number }> = [];
  let clusterEnd = -1;

  function flushCluster() {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      positioned.push({ ...c, totalCols });
    }
    cluster = [];
    clusterEnd = -1;
  }

  const colEnds: number[] = [];
  for (const item of items) {
    if (cluster.length > 0 && item.startM >= clusterEnd) {
      flushCluster();
      colEnds.length = 0;
    }

    let assignedCol = colEnds.findIndex((end) => end <= item.startM);
    if (assignedCol === -1) {
      assignedCol = colEnds.length;
      colEnds.push(item.endM);
    } else {
      colEnds[assignedCol] = item.endM;
    }

    cluster.push({ ...item, col: assignedCol });
    clusterEnd = Math.max(clusterEnd, item.endM);
  }
  flushCluster();

  return positioned;
}

export function CalendarGrid({
  granularity,
  fontSize = "md",
  hourHeightOverride,
  selectedDate,
  todayDate,
  dates,
  daysMap,
  showWeekends,
  showDeclined,
  showCompleted,
  onSelectDate,
  onSwitchToDay,
  onToggleOccurrence,
  onEditTask,
  onBackfillTask,
}: {
  granularity: CalendarGranularity;
  fontSize?: CalendarFontSize;
  hourHeightOverride?: number;
  selectedDate: string;
  todayDate: string;
  dates: string[];
  daysMap: Record<string, DailyDayPayload>;
  showWeekends: boolean;
  showDeclined: boolean;
  showCompleted: boolean;
  onSelectDate: (dateStr: string) => void;
  onSwitchToDay: (dateStr: string) => void;
  onToggleOccurrence: (occ: DailyOccurrenceDTO) => void;
  onEditTask: (taskId: string) => void;
  onBackfillTask: (taskId: string, dateStr: string) => void;
}) {
  const fs = FONT_SIZE_CONFIG[fontSize];
  const hourHeight = hourHeightOverride ?? fs.hourHeight;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [nowMinutes, setNowMinutes] = useState(getVietnamNowMinutes);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMinutes(getVietnamNowMinutes());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (
      (granularity === "day" ||
        granularity === "4days" ||
        granularity === "week") &&
      scrollRef.current
    ) {
      scrollRef.current.scrollTop = 6 * hourHeight - 12;
    }
  }, [granularity, hourHeight]);

  const visibleDates = useMemo(() => {
    if (granularity === "week" && !showWeekends) {
      return dates.filter((d) => {
        const wd = parseIsoDate(d).getUTCDay();
        return wd !== 0 && wd !== 6;
      });
    }
    return dates;
  }, [dates, granularity, showWeekends]);

  if (granularity === "year") {
    const year = Number(selectedDate.slice(0, 4));
    const months = Array.from({ length: 12 }, (_, idx) => idx);
    return (
      <div className="mac-card rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {months.map((mIdx) => {
            const first = new Date(Date.UTC(year, mIdx, 1));
            const startOffset = first.getUTCDay(); // Sunday = 0
            const daysInMonth = new Date(
              Date.UTC(year, mIdx + 1, 0)
            ).getUTCDate();
            const cells: Array<{ dayNum: number; iso: string } | null> = [];
            for (let i = 0; i < startOffset; i++) cells.push(null);
            for (let d = 1; d <= daysInMonth; d++) {
              const iso = toIsoDate(new Date(Date.UTC(year, mIdx, d)));
              cells.push({ dayNum: d, iso });
            }

            return (
              <div
                key={mIdx}
                className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.015] dark:bg-white/[0.02] p-3"
              >
                <div className="mb-2 text-xs font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
                  Tháng {mIdx + 1}
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[#86868b] dark:text-[#9aa0a6] mb-1">
                  {["CN", "T2", "T3", "T4", "T5", "T6", "T7"].map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {cells.map((cell, ci) => {
                    if (!cell) return <span key={ci} className="h-6" />;
                    const isToday = cell.iso === todayDate;
                    const isSel = cell.iso === selectedDate;
                    const wd = parseIsoDate(cell.iso).getUTCDay();
                    const isWeekend = wd === 0 || wd === 6;
                    if (!showWeekends && isWeekend) {
                      return (
                        <span
                          key={cell.iso}
                          className="h-6 flex items-center justify-center text-[11px] text-[#86868b]/35 dark:text-[#9aa0a6]/30"
                        >
                          {cell.dayNum}
                        </span>
                      );
                    }
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => onSwitchToDay(cell.iso)}
                        className={`h-6 w-6 mx-auto flex items-center justify-center rounded-full text-[11px] transition ${
                          isToday
                            ? "bg-[#007aff] dark:bg-[#a8c7fa] text-white dark:text-[#041e49] font-bold"
                            : isSel
                              ? "bg-black/15 dark:bg-white/20 text-[#1d1d1f] dark:text-white font-semibold"
                              : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
                        }`}
                      >
                        {cell.dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Month View (matching Image 1: Sunday-first, dot + time + title, "X mục khác")
  if (granularity === "month") {
    const [y, m] = selectedDate.split("-").map(Number);
    const firstOfMonth = new Date(Date.UTC(y, m - 1, 1));
    const startOffset = firstOfMonth.getUTCDay(); // Sunday = 0
    const gridStart = new Date(Date.UTC(y, m - 1, 1 - startOffset));

    // Use 5 weeks (35 days) if it covers the whole month, otherwise 6 weeks (42 days)
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const totalNeeded = startOffset + daysInMonth;
    const cellCount = totalNeeded <= 35 ? 35 : 42;

    const allCells: string[] = [];
    for (let i = 0; i < cellCount; i++) {
      allCells.push(toIsoDate(new Date(gridStart.getTime() + i * 86_400_000)));
    }

    const filteredCells = showWeekends
      ? allCells
      : allCells.filter((iso) => {
          const wd = parseIsoDate(iso).getUTCDay();
          return wd !== 0 && wd !== 6;
        });

    const colCount = showWeekends ? 7 : 5;
    const rowCount = filteredCells.length / colCount;

    return (
      <div className="mac-card rounded-2xl overflow-hidden border border-black/15 dark:border-white/15">
        <div
          className={`grid divide-x divide-y divide-black/15 dark:divide-white/15 ${
            showWeekends ? "grid-cols-7" : "grid-cols-5"
          }`}
          style={{
            minHeight: "calc(100vh - 105px)",
            gridTemplateRows: `repeat(${rowCount}, minmax(118px, 1fr))`,
          }}
        >
          {filteredCells.map((iso, idx) => {
            const dt = parseIsoDate(iso);
            const dayNum = dt.getUTCDate();
            const monthNum = dt.getUTCMonth() + 1;
            const inMonth = monthNum === m;
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const isTopRow = idx < colCount;
            const wdLabel = WEEKDAY_SUN_FIRST[dt.getUTCDay()];

            const dayData = daysMap[iso];
            const events = buildEventsForDay(
              dayData,
              showDeclined,
              showCompleted
            );
            const maxVisible = 6;
            const overflow = events.length - maxVisible;

            return (
              <div
                key={iso}
                onClick={() => onSelectDate(iso)}
                onDoubleClick={() => onSwitchToDay(iso)}
                className={`p-1.5 flex flex-col transition cursor-pointer overflow-hidden ${
                  isSelected
                    ? isToday
                      ? "bg-[#007aff]/[0.07] dark:bg-[#a8c7fa]/[0.09] ring-2 ring-inset ring-[#007aff]/60 dark:ring-[#a8c7fa]/60"
                      : "bg-[#7c3aed]/[0.06] dark:bg-[#c4b5fd]/[0.08] ring-2 ring-inset ring-[#7c3aed]/60 dark:ring-[#c4b5fd]/60"
                    : inMonth
                      ? "bg-transparent hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      : "bg-black/[0.02] dark:bg-white/[0.015] opacity-55 hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                }`}
              >
                {/* Top row weekday label + date number */}
                <div className="flex flex-col items-center mb-1">
                  {isTopRow && (
                    <span className="text-[10px] font-medium uppercase tracking-wide text-[#6e6e73] dark:text-[#9aa0a6] mb-0.5">
                      {wdLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSwitchToDay(iso);
                    }}
                    className={`h-6 min-w-6 px-1.5 rounded-full text-xs font-medium flex items-center justify-center transition ${
                      isToday
                        ? "bg-[#007aff] dark:bg-[#a8c7fa] text-white dark:text-[#041e49] font-bold"
                        : isSelected
                          ? "bg-[#7c3aed] dark:bg-[#c4b5fd] text-white dark:text-[#1e1b4b] font-bold"
                          : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.07] dark:hover:bg-white/[0.1]"
                    }`}
                  >
                    {dayNum === 1 ? `1 thg ${monthNum}` : dayNum}
                  </button>
                </div>

                {/* Compact dot + time + title list */}
                <div className="space-y-0.5 flex-1 min-w-0">
                  {events.slice(0, maxVisible).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (ev.occurrence) {
                          onToggleOccurrence(ev.occurrence);
                        } else if (ev.isDeclined) {
                          onBackfillTask(ev.taskId, iso);
                        } else {
                          onEditTask(ev.taskId);
                        }
                      }}
                      className={`w-full flex items-center gap-1.5 rounded px-1 py-[1px] text-left ${fs.monthText} leading-tight hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition ${
                        ev.isCompleted
                          ? "line-through opacity-55 text-[#6e6e73] dark:text-[#9aa0a6]"
                          : "text-[#1d1d1f] dark:text-[#e3e3e3]"
                      }`}
                      title={ev.title}
                    >
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          ev.isDeclined
                            ? "border border-[#7cacf8] bg-transparent"
                            : ev.isCompleted
                              ? "bg-[#34c759]"
                              : ev.isPlanned
                                ? "bg-[#7cacf8]/60"
                                : "bg-[#4b9cd3] dark:bg-[#539bf5]"
                        }`}
                      />
                      <span className="truncate">
                        {ev.startTime && (
                          <span className="mr-1 font-medium opacity-85">
                            {formatShortTime(ev.startTime)}
                          </span>
                        )}
                        <span className="font-medium">{ev.title}</span>
                      </span>
                    </button>
                  ))}
                  {overflow > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSwitchToDay(iso);
                      }}
                      className="w-full text-left px-1 pt-0.5 text-[11px] font-semibold text-[#6e6e73] dark:text-[#c4c7c5] hover:underline"
                    >
                      {overflow} mục khác
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Day, 4-Day, Week Time Grid (matching Image 2)
  const hours = Array.from(
    { length: END_HOUR - START_HOUR },
    (_, i) => START_HOUR + i
  );
  const nowTopPx = (nowMinutes / 60) * hourHeight;

  return (
    <div className="mac-card rounded-2xl overflow-hidden flex flex-col border border-black/15 dark:border-white/15">
      {/* Unified Scroll Container so header & body columns align 100% with scrollbar */}
      <div
        ref={scrollRef}
        className="relative overflow-y-auto max-h-[calc(100vh-115px)] bg-transparent dark:bg-[#131314]"
      >
        {/* Sticky Column Headers */}
        <div className="sticky top-0 z-30 flex border-b border-black/15 dark:border-white/15 bg-[#f8f9fa] dark:bg-[#18191b]">
          <div className="w-16 shrink-0 flex items-end justify-center pb-1.5 text-[10px] font-medium text-[#86868b] dark:text-[#9aa0a6] border-r border-black/15 dark:border-white/15">
            GMT+7
          </div>
          <div
            className="flex-1 grid divide-x divide-black/15 dark:divide-white/15"
            style={{
              gridTemplateColumns: `repeat(${visibleDates.length}, minmax(0, 1fr))`,
            }}
          >
          {visibleDates.map((iso) => {
            const dt = parseIsoDate(iso);
            const wd = WEEKDAY_SUN_FIRST[dt.getUTCDay()];
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const dayData = daysMap[iso];
            const events = buildEventsForDay(
              dayData,
              showDeclined,
              showCompleted
            );
            const allDayEvents = events.filter((e) => !e.startTime);

            return (
              <div
                key={iso}
                className={`flex flex-col min-w-0 transition ${
                  isSelected
                    ? isToday
                      ? "bg-[#007aff]/[0.08] dark:bg-[#a8c7fa]/[0.1] border-b-2 border-b-[#007aff] dark:border-b-[#a8c7fa]"
                      : "bg-[#7c3aed]/[0.08] dark:bg-[#c4b5fd]/[0.1] border-b-2 border-b-[#7c3aed] dark:border-b-[#c4b5fd]"
                    : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDate(iso)}
                  className="py-2 px-1.5 flex flex-col items-center gap-0.5 transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                >
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isToday
                        ? "text-[#007aff] dark:text-[#a8c7fa]"
                        : isSelected
                          ? "text-[#7c3aed] dark:text-[#c4b5fd]"
                          : "text-[#6e6e73] dark:text-[#9aa0a6]"
                    }`}
                  >
                    {wd}
                  </span>
                  <span
                    className={`h-9 w-9 rounded-full flex items-center justify-center text-xl font-normal ${
                      isToday
                        ? "bg-[#007aff] dark:bg-[#a8c7fa] text-white dark:text-[#041e49] font-semibold"
                        : isSelected
                          ? "bg-[#7c3aed] dark:bg-[#c4b5fd] text-white dark:text-[#1e1b4b] font-semibold"
                          : "text-[#1d1d1f] dark:text-[#e3e3e3]"
                    }`}
                  >
                    {dt.getUTCDate()}
                  </span>
                </button>

                {/* Unscheduled / All-day strip */}
                {allDayEvents.length > 0 && (
                  <div className="px-1 pb-1 space-y-0.5 border-t border-black/[0.04] dark:border-white/[0.06] pt-1">
                    {allDayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          ev.isDeclined
                            ? "border border-dashed border-[#ff9500]/60 text-[#ff9500] bg-[#ff9500]/10"
                            : ev.isCompleted
                              ? "bg-[#34c759]/20 text-[#1d7a34] dark:text-[#7ee787] line-through opacity-80"
                              : "bg-[#4b9cd3] text-[#0b192c] dark:bg-[#539bf5] dark:text-[#0d1117]"
                        }`}
                      >
                        {ev.occurrence && (
                          <button
                            type="button"
                            onClick={() => onToggleOccurrence(ev.occurrence!)}
                            className="shrink-0"
                            title="Đánh dấu hoàn thành"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        )}
                        {ev.isDeclined && (
                          <button
                            type="button"
                            onClick={() => onBackfillTask(ev.taskId, iso)}
                            className="shrink-0"
                            title="Ghi nhận bù"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTask(ev.taskId)}
                          className="truncate text-left flex-1"
                        >
                          {ev.title}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>

        {/* Hourly Grid Body */}
        <div className="flex">
        {/* Left Hour Labels */}
        <div
          className="w-16 shrink-0 border-r border-black/15 dark:border-white/15 select-none"
          style={{ height: `${hours.length * hourHeight}px` }}
        >
          {hours.map((h) => (
            <div
              key={h}
              className={`relative pr-2 text-right ${fs.gutterText} font-medium text-[#86868b] dark:text-[#9aa0a6]`}
              style={{ height: `${hourHeight}px` }}
            >
              {h > 0 && (
                <span className="relative -top-2">
                  {formatShortTime(`${String(h).padStart(2, "0")}:00`)}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Day Columns */}
        <div
          className="flex-1 grid divide-x divide-black/15 dark:divide-white/15 relative"
          style={{
            height: `${hours.length * hourHeight}px`,
            gridTemplateColumns: `repeat(${visibleDates.length}, minmax(0, 1fr))`,
          }}
        >
          {/* Horizontal hour grid lines */}
          <div className="pointer-events-none absolute inset-0">
            {hours.map((h) => (
              <div
                key={h}
                className="border-b border-black/10 dark:border-white/12"
                style={{ height: `${hourHeight}px` }}
              />
            ))}
          </div>

          {visibleDates.map((iso) => {
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const dayData = daysMap[iso];
            const timedEvents = layoutTimedEvents(
              buildEventsForDay(dayData, showDeclined, showCompleted)
            );

            return (
              <div
                key={iso}
                className={`relative h-full transition ${
                  isSelected
                    ? isToday
                      ? "bg-[#007aff]/[0.03] dark:bg-[#a8c7fa]/[0.04]"
                      : "bg-[#7c3aed]/[0.035] dark:bg-[#c4b5fd]/[0.045]"
                    : ""
                }`}
              >
                {/* Red Current Time Line */}
                {isToday && (
                  <div
                    className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                    style={{ top: `${nowTopPx}px` }}
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[#ea4335] shadow" />
                    <div className="h-[2px] flex-1 bg-[#ea4335]" />
                  </div>
                )}

                {/* Event Blocks (with side-by-side overlap layout) */}
                {timedEvents.map((ev) => {
                  const topPx = (ev.startM / 60) * hourHeight;
                  const heightPx = Math.max(
                    ((ev.endM - ev.startM) / 60) * hourHeight,
                    22
                  );
                  const leftPct = (ev.col / ev.totalCols) * 100;
                  const widthPct = (1 / ev.totalCols) * 100;
                  const isShort = heightPx < 42;

                  const timeLabel = ev.endTime
                    ? `${formatShortTime(ev.startTime!)} – ${formatShortTime(ev.endTime)}`
                    : formatShortTime(ev.startTime!);

                  return (
                    <div
                      key={ev.id}
                      style={{
                        top: `${topPx + 1}px`,
                        height: `${heightPx - 2}px`,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                      }}
                      className={`group absolute z-10 rounded-md px-2 py-1 ${fs.eventText} leading-tight overflow-hidden flex flex-col justify-start transition border ${
                        ev.isCompleted
                          ? "bg-[#34c759]/25 dark:bg-[#2ea043]/30 text-[#1d7a34] dark:text-[#aff5b4] border-[#34c759]/60"
                          : ev.isPlanned
                            ? "bg-[#007aff]/15 dark:bg-[#4b9cd3]/25 text-[#0051a8] dark:text-[#93c5fd] border-dashed border-[#007aff]/50"
                            : "bg-[#4b9cd3] dark:bg-[#5294cf] text-[#0b192c] dark:text-[#0d1117] border-black/25 dark:border-[#131314]/80 hover:brightness-105"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1 min-w-0">
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {ev.occurrence && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleOccurrence(ev.occurrence!);
                              }}
                              className={`h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center transition ${
                                ev.isCompleted
                                  ? "bg-[#34c759] border-[#34c759] text-white"
                                  : "border-current/40 hover:bg-black/10"
                              }`}
                              title={
                                ev.isCompleted
                                  ? "Bỏ hoàn thành"
                                  : "Đánh dấu hoàn thành"
                              }
                            >
                              {ev.isCompleted && (
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditTask(ev.taskId)}
                            className={`truncate font-semibold text-left ${
                              ev.isCompleted ? "line-through opacity-80" : ""
                            }`}
                          >
                            {ev.title}
                            {isShort ? `, ${formatShortTime(ev.startTime!)}` : ""}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditTask(ev.taskId)}
                          className="opacity-0 group-hover:opacity-100 shrink-0 rounded p-0.5 hover:bg-black/10"
                          title="Chỉnh sửa"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      </div>

                      {!isShort && (
                        <div
                          className={`${fs.eventSubText} font-medium opacity-85 truncate mt-0.5`}
                        >
                          {timeLabel}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      </div>
    </div>
  );
}
