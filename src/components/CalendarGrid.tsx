"use client";

import { layoutTimedEvents } from "@/lib/domain/calendar-layout";
import {
  getCalendarColorVars,
  resolveEventColor,
  type CalendarBorderStyle,
  type CalendarColorId,
  type CalendarColorMode,
} from "@/lib/domain/calendar-colors";
import { CalendarColorSwatches } from "./CalendarColorSwatches";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Edit3, MoreHorizontal, Plus } from "lucide-react";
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
    listId: string;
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

export function buildEventsForDay(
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
  colorMode = "auto",
  taskColors = {},
  borderStyle = "full",
  onSetTaskColor,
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
  colorMode?: CalendarColorMode;
  taskColors?: Record<string, CalendarColorId>;
  borderStyle?: CalendarBorderStyle;
  onSetTaskColor?: (taskId: string, color: CalendarColorId | null) => void;
  onSelectDate: (dateStr: string) => void;
  onSwitchToDay: (dateStr: string) => void;
  onToggleOccurrence: (occ: DailyOccurrenceDTO) => void;
  onEditTask: (taskId: string, date: string) => void;
  onBackfillTask: (taskId: string, dateStr: string) => void;
}) {
  const fs = FONT_SIZE_CONFIG[fontSize];
  const hourHeight = hourHeightOverride ?? fs.hourHeight;
  const showEventBorder = borderStyle === "full";
  const showGridLines = borderStyle !== "minimal";
  const scrollRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [nowMinutes, setNowMinutes] = useState(getVietnamNowMinutes);
  const [eventMenu, setEventMenu] = useState<{
    taskId: string;
    title: string;
    date: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!eventMenu) return;
    function handleDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setEventMenu(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setEventMenu(null);
    }
    function handleScroll() {
      setEventMenu(null);
    }
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [eventMenu]);

  function openEventMenu(
    e: React.MouseEvent<HTMLButtonElement>,
    taskId: string,
    title: string,
    date: string
  ) {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 216;
    const menuHeight = 148;
    const left = Math.min(
      window.innerWidth - menuWidth - 8,
      Math.max(8, rect.right - menuWidth)
    );
    const top =
      rect.bottom + menuHeight + 8 > window.innerHeight
        ? Math.max(8, rect.top - menuHeight - 6)
        : rect.bottom + 6;
    setEventMenu((curr) =>
      curr && curr.taskId === taskId && curr.date === date
        ? null
        : { taskId, title, date, top, left }
    );
  }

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
      <div
        className={`rounded-2xl overflow-hidden ${
          showGridLines
            ? "mac-card border border-black/15 dark:border-white/15"
            : "bg-white dark:bg-[#131314]"
        }`}
      >
        <div
          className={`grid ${
            showGridLines
              ? "divide-x divide-y divide-black/15 dark:divide-white/15"
              : ""
          } ${showWeekends ? "grid-cols-7" : "grid-cols-5"}`}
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
                          onEditTask(ev.taskId, iso);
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
                              : ""
                        }`}
                        style={
                          !ev.isDeclined && !ev.isCompleted
                            ? {
                                backgroundColor: resolveEventColor(
                                  ev.taskId,
                                  colorMode,
                                  taskColors
                                ).swatch,
                                opacity: ev.isPlanned ? 0.65 : 1,
                              }
                            : undefined
                        }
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
  const minWidth = 64 + visibleDates.length * 154;
  const nowTopPx = (nowMinutes / 60) * hourHeight;

  return (
    <div
      className={`rounded-2xl overflow-hidden flex flex-col ${
        showGridLines
          ? "mac-card border border-black/15 dark:border-white/15"
          : "bg-white dark:bg-[#131314]"
      }`}
    >
      {/* Unified Scroll Container so header & body columns align 100% with scrollbar */}
      <div
        ref={scrollRef}
        className="relative overflow-auto max-h-[calc(100dvh-115px)] bg-transparent dark:bg-[#131314]"
      >
        <div style={{ minWidth }}>
        {/* Sticky Column Headers */}
        <div
          className={`sticky top-0 z-30 flex bg-[#f8f9fa] dark:bg-[#18191b] ${
            showGridLines
              ? "border-b border-black/15 dark:border-white/15"
              : ""
          }`}
        >
          <div
            className={`sticky left-0 z-10 bg-[#f8f9fa] dark:bg-[#18191b] w-16 shrink-0 flex items-end justify-center pb-1.5 text-[10px] font-medium text-[#86868b] dark:text-[#9aa0a6] ${
              showGridLines
                ? "border-r border-black/15 dark:border-white/15"
                : ""
            }`}
          >
            GMT+7
          </div>
          <div
            className={`flex-1 grid ${
              showGridLines
                ? "divide-x divide-black/15 dark:divide-white/15"
                : ""
            }`}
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
                  <div className="max-h-[min(24dvh,7rem)] overflow-y-auto px-1 pb-1 space-y-0.5 border-t border-black/[0.04] dark:border-white/[0.06] pt-1">
                    {allDayEvents.map((ev) => {
                      const preset = resolveEventColor(ev.taskId, colorMode, taskColors);
                      return (
                      <div
                        key={ev.id}
                        style={
                          !ev.isDeclined && !ev.isCompleted
                            ? (getCalendarColorVars(preset, ev.isPlanned) as React.CSSProperties)
                            : undefined
                        }
                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          showEventBorder ? "border" : "border-0"
                        } ${
                          ev.isDeclined
                            ? "border-dashed border-[#ff9500]/60 text-[#ff9500] bg-[#ff9500]/10"
                            : ev.isCompleted
                              ? "border-[#34c759]/40 bg-[#34c759]/18 text-[#1d7a34] dark:text-[#a7f3d0] line-through opacity-80"
                              : ev.isPlanned
                                ? `cal-event-tinted ${showEventBorder ? "border-dashed" : ""}`
                                : "cal-event-tinted"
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
                          onClick={() => onEditTask(ev.taskId, iso)}
                          className="truncate text-left flex-1"
                        >
                          {ev.title}
                        </button>
                      </div>
                      );
                    })}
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
          className={`sticky left-0 z-20 bg-white dark:bg-[#131314] w-16 shrink-0 select-none ${
            showGridLines
              ? "border-r border-black/15 dark:border-white/15"
              : ""
          }`}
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
          className={`flex-1 grid relative ${
            showGridLines
              ? "divide-x divide-black/15 dark:divide-white/15"
              : ""
          }`}
          style={{
            height: `${hours.length * hourHeight}px`,
            gridTemplateColumns: `repeat(${visibleDates.length}, minmax(0, 1fr))`,
          }}
        >
          {/* Horizontal hour grid lines */}
          {showGridLines && (
            <div className="pointer-events-none absolute inset-0">
              {hours.map((h) => (
                <div
                  key={h}
                  className="border-b border-black/10 dark:border-white/12"
                  style={{ height: `${hourHeight}px` }}
                />
              ))}
            </div>
          )}

          {visibleDates.map((iso) => {
            const isToday = iso === todayDate;
            const isSelected = iso === selectedDate;
            const dayData = daysMap[iso];
            const timedEvents = layoutTimedEvents(
              buildEventsForDay(dayData, showDeclined, showCompleted),
              hourHeight,
              fontSize === "xl" ? 20 : 18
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
                    className="pointer-events-none absolute left-0 right-0 z-[15] -translate-y-1/2 flex items-center"
                    style={{ top: `${nowTopPx}px` }}
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#ea4335] ring-2 ring-white dark:ring-[#131314] shadow-sm" />
                    <div className="h-[2.5px] flex-1 bg-[#ea4335] shadow-[0_0_4px_rgba(234,67,53,0.45)]" />
                  </div>
                )}

                {/* Event Blocks (with side-by-side overlap layout) */}
                {timedEvents.map((ev) => {
                  const compact = ev.height < 28;
                  const gap = ev.height >= 20 ? 2 : 0;
                  const leftPct = (ev.col / ev.totalCols) * 100;
                  const widthPct = (1 / ev.totalCols) * 100;
                  const isShort = ev.height < (fontSize === "xl" ? 52 : 44);

                  const timeLabel = ev.endTime
                    ? `${formatShortTime(ev.startTime!)} – ${formatShortTime(ev.endTime)}`
                    : formatShortTime(ev.startTime!);
                  const preset = resolveEventColor(ev.taskId, colorMode, taskColors);
                  const tintVars = !ev.isCompleted
                    ? (getCalendarColorVars(preset, ev.isPlanned) as React.CSSProperties)
                    : undefined;

                  return (
                    <div
                      key={ev.id}
                      style={{
                        top: ev.top + gap / 2,
                        height: ev.height - gap,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        ...tintVars,
                      }}
                      title={`${ev.title} · ${timeLabel}`}
                      className={`group absolute z-10 rounded-md px-1.5 leading-tight overflow-hidden flex flex-col transition ${
                        showEventBorder ? "border" : "border-0"
                      } ${compact ? "justify-center text-[11px]" : "py-1 " + fs.eventText} ${
                        ev.isCompleted
                          ? "bg-[#34c759]/18 dark:bg-[#2ea043]/22 text-[#1d7a34] dark:text-[#a7f3d0] border-[#34c759]/45"
                          : ev.isPlanned
                            ? `cal-event-tinted ${showEventBorder ? "border-dashed" : ""}`
                            : "cal-event-tinted"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0 shrink-0">
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {ev.occurrence && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleOccurrence(ev.occurrence!);
                              }}
                              className={`${compact ? "size-3" : "size-3.5"} shrink-0 rounded-full border flex items-center justify-center transition ${
                                ev.isCompleted
                                  ? "bg-[#34c759] border-[#34c759] text-white"
                                  : "border-current/45 hover:bg-white/15"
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
                            onClick={() => onEditTask(ev.taskId, iso)}
                            title={`${ev.title} · ${timeLabel}`}
                            className={`min-w-0 flex-1 truncate font-semibold text-left ${
                              ev.isCompleted ? "line-through opacity-80" : ""
                            }`}
                          >
                            {ev.title}
                            {isShort && <span className="ml-1 font-medium opacity-85">{ev.startTime}{ev.endTime ? "–" + ev.endTime : ""}</span>}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => openEventMenu(e, ev.taskId, ev.title, iso)}
                          className="hidden group-hover:flex group-focus-within:flex shrink-0 h-4 w-4 items-center justify-center rounded hover:bg-black/15 dark:hover:bg-white/15"
                          title="Đổi màu / chỉnh sửa"
                          aria-label={`Tùy chọn cho ${ev.title}`}
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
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

      {eventMenu && (
        <div
          ref={menuRef}
          role="dialog"
          aria-label={`Chọn màu cho ${eventMenu.title}`}
          style={{ top: eventMenu.top, left: eventMenu.left }}
          className="fixed z-50 w-[216px] rounded-2xl border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#202124] p-3 shadow-[0_12px_32px_rgba(0,0,0,0.18)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.65)] space-y-2.5"
        >
          <div className="truncate text-[11px] font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
            {eventMenu.title}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-[#6e6e73] dark:text-[#9aa0a6]">
              <span>Màu nền nhạt</span>
              {taskColors[eventMenu.taskId] && onSetTaskColor && (
                <button
                  type="button"
                  onClick={() => {
                    onSetTaskColor(eventMenu.taskId, null);
                    setEventMenu(null);
                  }}
                  className="text-[#007aff] dark:text-[#8ab4f8] hover:underline"
                >
                  Tự động
                </button>
              )}
            </div>
            <CalendarColorSwatches
              selected={taskColors[eventMenu.taskId] ?? null}
              includeNone
              columnsClass="grid-cols-5 gap-1.5"
              onSelect={(id) => {
                onSetTaskColor?.(eventMenu.taskId, id);
                setEventMenu(null);
              }}
            />
          </div>

          <div className="border-t border-black/[0.07] dark:border-white/[0.09] pt-2">
            <button
              type="button"
              onClick={() => {
                const { taskId, date } = eventMenu;
                setEventMenu(null);
                onEditTask(taskId, date);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#6e6e73] dark:text-[#9aa0a6]" />
              Chỉnh sửa lịch
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
