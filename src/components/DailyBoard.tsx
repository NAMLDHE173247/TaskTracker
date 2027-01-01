"use client";

import type { DayEdit } from "./EditDailyItem";
import { HelpTip } from "./HelpTip";
import { copyTextToClipboard } from "@/lib/clipboard";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  BookOpen,
  Calendar,
  ChartColumn,
  NotebookPen,
  Import,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Moon,
  Palette,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import {
  CALENDAR_BORDER_OPTIONS,
  CALENDAR_STORAGE_KEYS,
  getCalendarColorVars,
  readCalendarBorderStyle,
  readCalendarColorMode,
  readCalendarTaskColors,
  resolveEventColor,
  writeCalendarTaskColors,
  type CalendarBorderStyle,
  type CalendarColorId,
  type CalendarColorMode,
} from "@/lib/domain/calendar-colors";
import { CalendarColorSwatches } from "./CalendarColorSwatches";
import type {
  DailyOccurrenceDTO,
  ListDTO,
  MasteryLevelDTO,
  WorkspaceDTO,
} from "@/types/tracker";
import {
  buildEventsForDay,
  CalendarGrid,
  type CalendarFontSize,
  type CalendarGranularity,
  type DailyDayPayload,
} from "./CalendarGrid";
import type { TodaySummary } from "./ShellContext";
import { useTheme } from "./ThemeProvider";

const EditDailyItem = dynamic(() => import("./EditDailyItem").then((m) => m.EditDailyItem), { loading: LoadingPanel });
const ScheduleImport = dynamic(() => import("./ScheduleImport").then((m) => m.ScheduleImport), { loading: LoadingPanel });
const WeeklyProgress = dynamic(() => import("./WeeklyProgress").then((m) => m.WeeklyProgress), { loading: LoadingPanel });
const DailyTaskModal = dynamic(() => import("./DailyTaskModal").then((m) => m.DailyTaskModal), { loading: LoadingPanel });
const DailyTaskDrawer = dynamic(() => import("./DailyTaskDrawer").then((m) => m.DailyTaskDrawer), { loading: LoadingPanel });
const LearningRecordForm = dynamic(() => import("./LearningRecordForm").then((m) => m.LearningRecordForm), { loading: LoadingPanel });
const DailyDraftPanel = dynamic(() => import("./DailyDraftPanel").then((m) => m.DailyDraftPanel), { loading: LoadingPanel });
const BulkColorModal = dynamic(() => import("./BulkColorModal").then((m) => m.BulkColorModal), { loading: LoadingPanel });
import { PREFS_CHANGE_EVENT } from "./SystemSettingsModal";
import type { BulkColorTaskItem } from "./BulkColorModal";

function shiftIsoDate(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function shiftIsoMonth(dateStr: string, deltaMonths: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const targetFirst = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const lastDay = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth(), clampedDay)
  )
    .toISOString()
    .slice(0, 10);
}

function getSundayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const offset = dt.getUTCDay(); // Sunday = 0
  return new Date(dt.getTime() - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function getDateRangeForView(
  selectedDate: string,
  granularity: CalendarGranularity
): { startDate: string; endDate: string; dates: string[] } {
  if (granularity === "day") {
    return {
      startDate: selectedDate,
      endDate: selectedDate,
      dates: [selectedDate],
    };
  }
  if (granularity === "4days") {
    const dates = [0, 1, 2, 3].map((i) => shiftIsoDate(selectedDate, i));
    return { startDate: dates[0], endDate: dates[3], dates };
  }
  if (granularity === "week") {
    const sun = getSundayOfWeek(selectedDate);
    const dates = Array.from({ length: 7 }, (_, i) => shiftIsoDate(sun, i));
    return { startDate: dates[0], endDate: dates[6], dates };
  }
  if (granularity === "month") {
    const [y, m] = selectedDate.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const startOffset = first.getUTCDay(); // Sunday = 0
    const gridStart = new Date(Date.UTC(y, m - 1, 1 - startOffset))
      .toISOString()
      .slice(0, 10);
    const dates = Array.from({ length: 42 }, (_, i) =>
      shiftIsoDate(gridStart, i)
    );
    return { startDate: dates[0], endDate: dates[41], dates };
  }
  // year: only load selectedDate for summary
  return {
    startDate: selectedDate,
    endDate: selectedDate,
    dates: [selectedDate],
  };
}

const GRANULARITY_LABELS: Record<CalendarGranularity, string> = {
  day: "Ngày",
  "4days": "4 ngày",
  week: "Tuần",
  month: "Tháng",
  year: "Năm",
};

const VIEW_MENU_OPTIONS: Array<{
  key: CalendarGranularity;
  label: string;
  shortcut: string;
}> = [
  { key: "day", label: "Ngày", shortcut: "D" },
  { key: "week", label: "Tuần", shortcut: "W" },
  { key: "month", label: "Tháng", shortcut: "M" },
  { key: "year", label: "Năm", shortcut: "Y" },
  { key: "4days", label: "4 ngày", shortcut: "4" },
];

export function DailyBoard({
  workspaces,
  lists,
  masteryLevels,
  scopedListId,
  onShellRefresh,
  onTodaySummaryChange,
}: {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
  scopedListId?: string;
  onShellRefresh: () => void;
  onTodaySummaryChange?: React.Dispatch<React.SetStateAction<TodaySummary | null>>;
}) {
  const todayDefault = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [selectedDate, setSelectedDate] = useState(todayDefault);
  const [granularity, setGranularity] = useState<CalendarGranularity>("4days");
  const [displayMode, setDisplayMode] = useState<"calendar" | "list">("calendar");
  const [showDraft, setShowDraft] = useState(false);
  const [showWeekends, setShowWeekends] = useState(true);
  const [showDeclined, setShowDeclined] = useState(true);
  const [showCompleted, setShowCompleted] = useState(true);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showBulkColor, setShowBulkColor] = useState(false);
  const [expandedOccIds, setExpandedOccIds] = useState<Record<string, boolean>>({});
  const [listColorTaskId, setListColorTaskId] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<CalendarColorMode>("auto");
  const [taskColors, setTaskColors] = useState<Record<string, CalendarColorId>>({});
  const [borderStyle, setBorderStyle] = useState<CalendarBorderStyle>("full");
  const [calendarFontSize, setCalendarFontSize] =
    useState<CalendarFontSize>("md");
  const [hourHeight, setHourHeight] = useState<number>(80);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();

  const loadCalendarPrefs = useCallback(() => {
    setColorMode(readCalendarColorMode());
    setTaskColors(readCalendarTaskColors());
    setBorderStyle(readCalendarBorderStyle());
    try {
      const savedSize = localStorage.getItem(CALENDAR_STORAGE_KEYS.fontSize);
      setCalendarFontSize(
        savedSize === "sm" ||
          savedSize === "md" ||
          savedSize === "lg" ||
          savedSize === "xl"
          ? savedSize
          : "md"
      );
      const savedHeight = Number(
        localStorage.getItem(CALENDAR_STORAGE_KEYS.hourHeight)
      );
      setHourHeight(savedHeight >= 48 && savedHeight <= 180 ? savedHeight : 80);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCalendarPrefs();
    window.addEventListener(PREFS_CHANGE_EVENT, loadCalendarPrefs);
    return () => window.removeEventListener(PREFS_CHANGE_EVENT, loadCalendarPrefs);
  }, [loadCalendarPrefs]);

  function updateBorderStyle(next: CalendarBorderStyle) {
    setBorderStyle(next);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.borderStyle, next);
    } catch {
      // ignore
    }
  }

  function updateColorMode(mode: CalendarColorMode) {
    setColorMode(mode);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.colorMode, mode);
    } catch {
      // ignore
    }
  }

  function updateTaskColor(taskId: string, color: CalendarColorId | null) {
    setTaskColors((prev) => {
      const next = { ...prev };
      if (color === null) delete next[taskId];
      else next[taskId] = color;
      writeCalendarTaskColors(next);
      return next;
    });
  }

  function applyBulkTaskColors(taskIds: string[], color: CalendarColorId | null) {
    setTaskColors((prev) => {
      const next = { ...prev };
      for (const taskId of taskIds) {
        if (color === null) delete next[taskId];
        else next[taskId] = color;
      }
      writeCalendarTaskColors(next);
      return next;
    });
  }

  function resetAllTaskColors() {
    setTaskColors({});
    writeCalendarTaskColors({});
  }

  function updateFontSize(size: CalendarFontSize) {
    setCalendarFontSize(size);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.fontSize, size);
    } catch {
      // ignore
    }
  }

  function updateHourHeight(val: number) {
    const clamped = Math.min(180, Math.max(48, val));
    setHourHeight(clamped);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.hourHeight, String(clamped));
    } catch {
      // ignore
    }
  }

  const [daysMap, setDaysMap] = useState<Record<string, DailyDayPayload>>({});
  const bulkColorTasks = useMemo<BulkColorTaskItem[]>(() => {
    const map = new Map<string, BulkColorTaskItem & { sortTime: string }>();
    for (const day of Object.values(daysMap)) {
      for (const occ of day.occurrences || []) {
        if (!map.has(occ.taskId)) {
          const st = occ.taskSnapshot.startTime || "";
          const et = occ.taskSnapshot.endTime || "";
          map.set(occ.taskId, {
            taskId: occ.taskId,
            title: occ.taskSnapshot.title,
            timeLabel: st ? (et ? `${st}–${et}` : st) : undefined,
            sortTime: st || "99:99",
          });
        }
      }
      for (const pt of day.plannedTasks || []) {
        if (!map.has(pt.taskId)) {
          const st = pt.startTime || "";
          const et = pt.endTime || "";
          map.set(pt.taskId, {
            taskId: pt.taskId,
            title: pt.title,
            timeLabel: st ? (et ? `${st}–${et}` : st) : undefined,
            sortTime: st || "99:99",
          });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) =>
        a.sortTime !== b.sortTime
          ? a.sortTime.localeCompare(b.sortTime)
          : a.title.localeCompare(b.title)
      )
      .map(({ taskId, title, timeLabel }) => ({ taskId, title, timeLabel }));
  }, [daysMap]);
  const [loading, setLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [panel, setPanel] = useState<"week" | "import" | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [dayEdit, setDayEdit] = useState<DayEdit | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [journalPrompt, setJournalPrompt] = useState<{
    taskId: string;
    taskTitle: string;
    masteryLevel: number;
    workspaceId: string;
  } | null>(null);

  const fetchedAt = useRef(new Map<string, number>());
  const request = useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState(false);

  const data = daysMap[selectedDate] ?? null;
  const [copyMessage, setCopyMessage] = useState("");
  useEffect(() => {
    if (!copyMessage) return;
    const timer = window.setTimeout(() => setCopyMessage(""), 2500);
    return () => window.clearTimeout(timer);
  }, [copyMessage]);

  async function copyDaySchedule() {
    if (!data) return;
    const events = buildEventsForDay(data, showDeclined, showCompleted);
    if (!events.length) {
      setCopyMessage("Không có việc để copy");
      return;
    }

    events.sort((a, b) =>
      (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99")
    );
    const lines = events.map(({ startTime, endTime, title, isCompleted, isPlanned }) => {
      const time = [startTime, endTime].filter(Boolean).join("–");
      const status = isPlanned ? "Dự kiến" : isCompleted ? "Đã hoàn thành" : "Chưa hoàn thành";
      return [time, title, `[${status}]`].filter(Boolean).join(" ");
    });
    const date = selectedDate.split("-").reverse().join("/");
    const copied = await copyTextToClipboard([`Lịch ngày ${date}`, ...lines].join("\n"));
    setCopyMessage(copied ? `Đã copy lịch ${date}` : "Không thể copy lịch");
  }

  const rangeInfo = useMemo(
    () => getDateRangeForView(selectedDate, granularity),
    [selectedDate, granularity]
  );

  const todaySummary = daysMap[todayDefault]?.summary;
  useEffect(() => {
    if (!scopedListId && todaySummary) onTodaySummaryChange?.(todaySummary);
  }, [scopedListId, todaySummary, onTodaySummaryChange]);

  function applySinglePayload(date: string, payload: DailyDayPayload) {
    setDaysMap((prev) => ({ ...prev, [date]: payload }));
  }

  const loadRange = useCallback(async (force = false) => {
    const { dates, startDate, endDate } = rangeInfo;
    request.current?.abort();
    setLoadError(false);
    if (force) fetchedAt.current.clear();
    const freshAfter = Date.now() - 30_000;
    if (dates.every((day) => (fetchedAt.current.get(day) ?? 0) > freshAfter)) {
      setIsFetching(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setIsFetching(true);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      if (scopedListId) params.set("listId", scopedListId);
      const res = dates.includes(todayDefault)
        ? await fetch("/api/daily/range", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ startDate, endDate, listId: scopedListId }),
            signal,
          })
        : await fetch("/api/daily/range?" + params, { signal });
      if (!res.ok) throw new Error("Calendar request failed");
      const { days } = (await res.json()) as { days: Record<string, DailyDayPayload> };
      if (signal.aborted) return;
      const now = Date.now();
      for (const date of Object.keys(days)) fetchedAt.current.set(date, now);
      // Drop expired days when paging through longer ranges.
      for (const [date, time] of fetchedAt.current) {
        if (time < freshAfter) fetchedAt.current.delete(date);
      }
      const keep = new Set(fetchedAt.current.keys());
      setDaysMap((prev) => ({
        ...Object.fromEntries(Object.entries(prev).filter(([date]) => keep.has(date))),
        ...days,
      }));
    } catch {
      if (!signal.aborted) setLoadError(true);
    } finally {
      if (!signal.aborted) {
        setLoading(false);
        setIsFetching(false);
      }
    }
  }, [rangeInfo, scopedListId, todayDefault]);

  useEffect(() => {
    loadRange();
    return () => request.current?.abort();
  }, [loadRange]);

  useEffect(() => {
    if (!listColorTaskId) return;
    function handleDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-list-color-root]")) {
        setListColorTaskId(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setListColorTaskId(null);
    }
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [listColorTaskId]);

  // Outside click for popovers
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        viewMenuRef.current &&
        !viewMenuRef.current.contains(e.target as Node)
      ) {
        setViewMenuOpen(false);
      }
      if (
        monthPickerRef.current &&
        !monthPickerRef.current.contains(e.target as Node)
      ) {
        setMonthPickerOpen(false);
      }
      if (
        settingsRef.current &&
        !settingsRef.current.contains(e.target as Node)
      ) {
        setSettingsOpen(false);
      }
    }
    function handlePopoverEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSettingsOpen(false);
        setViewMenuOpen(false);
        setMonthPickerOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handlePopoverEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handlePopoverEscape);
    };
  }, []);

  // Keyboard shortcuts D, W, M, Y, 4, T
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (panel || dayEdit || editingTaskId || showCreate) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "d") setGranularity("day");
      else if (key === "w") setGranularity("week");
      else if (key === "m") setGranularity("month");
      else if (key === "y") setGranularity("year");
      else if (key === "4") setGranularity("4days");
      else if (key === "t") setSelectedDate(todayDefault);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [todayDefault, panel, dayEdit, editingTaskId, showCreate]);

  function editItem(taskId: string, date: string) {
    const day = daysMap[date];
    const occurrence = day?.occurrences.find((occ) => occ.taskId === taskId);
    const plan = day?.plannedTasks.find((item) => item.taskId === taskId);
    const fields = occurrence?.taskSnapshot ?? plan;
    const listId = occurrence?.listId ?? plan?.listId;
    if (!fields || !listId || occurrence?.parentArchived) {
      setEditingTaskId(taskId);
      return;
    }
    setDayEdit({
      date, taskId, listId, title: fields.title, notes: fields.notes,
      startTime: fields.startTime, endTime: fields.endTime,
    });
  }

  function navigatePeriod(dir: -1 | 1) {
    if (granularity === "day") {
      setSelectedDate((d) => shiftIsoDate(d, dir));
    } else if (granularity === "4days") {
      setSelectedDate((d) => shiftIsoDate(d, dir * 4));
    } else if (granularity === "week") {
      setSelectedDate((d) => shiftIsoDate(d, dir * 7));
    } else if (granularity === "month") {
      setSelectedDate((d) => shiftIsoMonth(d, dir));
    } else {
      setSelectedDate((d) => shiftIsoMonth(d, dir * 12));
    }
  }

  async function toggleOccurrence(occ: DailyOccurrenceDTO) {
    const occDate = occ.occurrenceDate;
    const targetDay = daysMap[occDate];
    if (!targetDay) return;

    const nextCompleted = !occ.isCompleted;
    const prevDay = targetDay;

    const optimisticOccurrences = targetDay.occurrences.map((item) =>
      item._id === occ._id
        ? {
            ...item,
            isCompleted: nextCompleted,
            completedAt: nextCompleted ? new Date().toISOString() : null,
          }
        : item
    );
    const optimisticSummary = {
      completedCount: optimisticOccurrences.filter((o) => o.isCompleted).length,
      totalCount: targetDay.summary.totalCount,
    };
    applySinglePayload(occDate, {
      ...targetDay,
      occurrences: optimisticOccurrences,
      summary: optimisticSummary,
    });

    try {
      const res = await fetch(`/api/daily/${occ._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextCompleted }),
      });
      if (!res.ok) {
        applySinglePayload(occDate, prevDay);
        return;
      }
      const json = await res.json();
      const updated = json.occurrence as DailyOccurrenceDTO;
      setDaysMap((curr) => {
        const currDay = curr[occDate];
        if (!currDay) return curr;
        const merged = currDay.occurrences.map((item) =>
          item._id === updated._id ? { ...item, ...updated } : item
        );
        const nextSummary = {
          completedCount: merged.filter((o) => o.isCompleted).length,
          totalCount: currDay.summary.totalCount,
        };
        const nextDayState = {
          ...currDay,
          occurrences: merged,
          summary: nextSummary,
        };
        return { ...curr, [occDate]: nextDayState };
      });
      if (
        nextCompleted &&
        updated.relatedTasks &&
        updated.relatedTasks.length > 0
      ) {
        const target = updated.relatedTasks[0];
        setJournalPrompt({
          taskId: target._id,
          taskTitle: target.title,
          masteryLevel: target.masteryLevel,
          workspaceId: target.workspaceId,
        });
      }
    } catch {
      applySinglePayload(occDate, prevDay);
    }
  }

  async function toggleSubCheck(
    occ: DailyOccurrenceDTO,
    checklistItemId: string,
    currentVal: boolean
  ) {
    const occDate = occ.occurrenceDate;
    const targetDay = daysMap[occDate];
    if (!targetDay) return;
    const prevDay = targetDay;
    const nextCheckVal = !currentVal;

    const optimisticOccurrences = targetDay.occurrences.map((item) => {
      if (item._id !== occ._id) return item;
      const nextChecks = (item.checks || []).map((chk) =>
        chk.checklistItemId === checklistItemId
          ? {
              ...chk,
              isCompleted: nextCheckVal,
              completedAt: nextCheckVal ? new Date().toISOString() : null,
            }
          : chk
      );
      const allChecked =
        nextChecks.length > 0 && nextChecks.every((c) => c.isCompleted);
      return {
        ...item,
        checks: nextChecks,
        isCompleted: nextChecks.length > 0 ? allChecked : item.isCompleted,
      };
    });
    const optimisticSummary = {
      completedCount: optimisticOccurrences.filter((o) => o.isCompleted).length,
      totalCount: targetDay.summary.totalCount,
    };
    applySinglePayload(occDate, {
      ...targetDay,
      occurrences: optimisticOccurrences,
      summary: optimisticSummary,
    });

    try {
      const res = await fetch(`/api/daily/${occ._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toggleCheckItemId: checklistItemId,
          checkCompleted: nextCheckVal,
        }),
      });
      if (!res.ok) {
        applySinglePayload(occDate, prevDay);
        return;
      }
      const json = await res.json();
      const updated = json.occurrence as DailyOccurrenceDTO;
      setDaysMap((curr) => {
        const currDay = curr[occDate];
        if (!currDay) return curr;
        const merged = currDay.occurrences.map((item) =>
          item._id === updated._id ? { ...item, ...updated } : item
        );
        const nextSummary = {
          completedCount: merged.filter((o) => o.isCompleted).length,
          totalCount: currDay.summary.totalCount,
        };
        const nextDayState = {
          ...currDay,
          occurrences: merged,
          summary: nextSummary,
        };
        return { ...curr, [occDate]: nextDayState };
      });
    } catch {
      applySinglePayload(occDate, prevDay);
    }
  }

  async function saveOccurrenceNote(occId: string) {
    if (noteDrafts[occId] === undefined) return;
    setNoteErrors((prev) => {
      if (!prev[occId]) return prev;
      const next = { ...prev };
      delete next[occId];
      return next;
    });
    try {
      const res = await fetch(`/api/daily/${occId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteDrafts[occId] ?? "" }),
      });
      if (!res.ok) {
        setNoteErrors((prev) => ({
          ...prev,
          [occId]: "Không lưu được ghi chú. Vui lòng thử lại.",
        }));
      }
    } catch {
      setNoteErrors((prev) => ({
        ...prev,
        [occId]: "Lỗi mạng khi lưu ghi chú. Dữ liệu chưa được lưu.",
      }));
    }
  }

  async function handleBackfill(taskId: string, dateStr = selectedDate) {
    const res = await fetch("/api/daily/backfill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, date: dateStr }),
    });
    if (res.ok) {
      await loadRange(true);
    }
  }

  const [selYear, selMonth] = selectedDate.split("-").map(Number);
  const completed = data?.summary.completedCount ?? 0;
  const total = data?.summary.totalCount ?? 0;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const weekendToggleDisabled =
    granularity === "day" || granularity === "4days";

  const visibleListOccurrences = (data?.occurrences || []).filter(
    (occ) => showCompleted || !occ.isCompleted
  );

  return (
    <div className="space-y-2.5">
      {/* Single Compact Google Calendar-style Top Toolbar */}
      {!showDraft && (
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[40px]">
        {/* Left Navigation: Hôm nay + < > + Tháng MM, YYYY ▾ + Compact Progress */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(todayDefault)}
            className="ios-press rounded-full border border-black/15 dark:border-white/20 bg-white/80 dark:bg-transparent px-3.5 py-1 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]"
          >
            Hôm nay
          </button>
          <HelpTip label="Lịch hằng ngày">Chọn ngày rồi chuyển sang Việc cần làm để đánh dấu từng bước hoặc ghi chú riêng cho ngày đó. Nhấn T để về hôm nay, D để xem ngày, W để xem tuần và M để xem tháng.</HelpTip>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              className="ios-press rounded-full p-1 text-[#5f6368] dark:text-[#9aa0a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white"
              title="Khoảng trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              className="ios-press rounded-full p-1 text-[#5f6368] dark:text-[#9aa0a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white"
              title="Khoảng sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="relative" ref={monthPickerRef}>
            <button
              type="button"
              onClick={() => setMonthPickerOpen((v) => !v)}
              className="ios-press flex items-center gap-1 rounded-lg px-2 py-1 text-base sm:text-lg font-medium tracking-tight text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
            >
              <span>
                {granularity === "year"
                  ? `Năm ${selYear}`
                  : `Tháng ${selMonth}, ${selYear}`}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#5f6368] dark:text-[#9aa0a6]" />
            </button>

            {monthPickerOpen && (
              <div className="absolute left-0 top-full mt-1.5 z-40 w-64 rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#282a2c] p-4 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate((d) => shiftIsoMonth(d, -12))
                    }
                    className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10 text-[#1d1d1f] dark:text-[#e3e3e3]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
                    Năm {selYear}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate((d) => shiftIsoMonth(d, 12))
                    }
                    className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10 text-[#1d1d1f] dark:text-[#e3e3e3]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        const target = `${selYear}-${String(m).padStart(2, "0")}-01`;
                        setSelectedDate(target);
                        setMonthPickerOpen(false);
                      }}
                      className={`rounded-xl py-1.5 text-xs font-medium transition ${
                        m === selMonth
                          ? "bg-[#007aff] dark:bg-[#8ab4f8] text-white dark:text-[#131314] font-semibold"
                          : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/5 dark:hover:bg-white/10"
                      }`}
                    >
                      Tháng {m}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-black/[0.06] dark:border-white/10">
                  <label className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#9aa0a6] mb-1">
                    Chọn ngày cụ thể
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedDate(e.target.value);
                        setMonthPickerOpen(false);
                      }
                    }}
                    className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-[#f5f5f7] dark:bg-[#1e1f20] px-2.5 py-1.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <span
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#34c759]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#248a3d] dark:text-[#7ee787]"
            title={`Ngày ${selectedDate}: Hoàn thành ${completed}/${total}`}
          >
            {completed}/{total} ({percent}%)
          </span>
          <button
            type="button"
            aria-pressed={showDraft}
            onClick={() => setShowDraft((v) => !v)}
            title={showDraft ? "Đóng phần nháp" : "Mở phần nháp của ngày đang chọn trong khung lịch"}
            className={`ios-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
              showDraft
                ? "border-[#007aff] bg-[#007aff]/12 text-[#007aff] dark:border-[#8ab4f8] dark:bg-[#004a77]/70 dark:text-[#c2e7ff]"
                : "border-black/15 hover:bg-black/5 dark:border-white/25 dark:hover:bg-white/10"
            }`}
          >
            <NotebookPen className="size-3.5" />
            Nháp
          </button>
          {isFetching && (
            <span className="text-[11px] font-medium text-[#86868b] dark:text-[#9aa0a6] animate-pulse">
              Đồng bộ...
            </span>
          )}
        </div>

        {/* Left-aligned View Controls: 4 ngày ▾ + Tiến độ tuần + Nhập lịch AI + Calendar/Tasks toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap items-center gap-2">
          {/* Granularity Dropdown (4 ngày ▾) */}
          <div className="relative" ref={viewMenuRef}>
            <button
              type="button"
              onClick={() => setViewMenuOpen((v) => !v)}
              className="ios-press flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/25 bg-white/80 dark:bg-[#3c4043]/60 px-3.5 py-1 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-[#3c4043]"
            >
              <span>{GRANULARITY_LABELS[granularity]}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#5f6368] dark:text-[#e3e3e3]" />
            </button>

            {viewMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 z-40 w-72 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#282a2c] py-2 shadow-2xl">
                <div className="space-y-0.5">
                  {VIEW_MENU_OPTIONS.map((opt) => {
                    const active = granularity === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setGranularity(opt.key);
                          setDisplayMode("calendar");
                          setViewMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-4 py-2 text-sm transition ${
                          active
                            ? "bg-[#007aff]/10 dark:bg-white/[0.08] font-semibold text-[#007aff] dark:text-white"
                            : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="text-xs font-medium text-[#86868b] dark:text-[#9aa0a6]">
                          {opt.shortcut}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="my-2 border-t border-black/[0.08] dark:border-white/[0.12]" />

                <div className="space-y-0.5">
                  <button
                    type="button"
                    disabled={weekendToggleDisabled}
                    onClick={() => setShowWeekends((v) => !v)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition ${
                      weekendToggleDisabled
                        ? "opacity-45 cursor-not-allowed text-[#86868b] dark:text-[#9aa0a6]"
                        : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <span className="w-4 flex items-center justify-center">
                      {showWeekends && (
                        <Check className="h-4 w-4 text-[#007aff] dark:text-[#8ab4f8]" />
                      )}
                    </span>
                    <span>Hiển thị các ngày cuối tuần</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDeclined((v) => !v)}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition"
                  >
                    <span className="w-4 flex items-center justify-center">
                      {showDeclined && (
                        <Check className="h-4 w-4 text-[#007aff] dark:text-[#8ab4f8]" />
                      )}
                    </span>
                    <span>Hiển thị sự kiện bị từ chối</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCompleted((v) => !v)}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition"
                  >
                    <span className="w-4 flex items-center justify-center">
                      {showCompleted && (
                        <Check className="h-4 w-4 text-[#007aff] dark:text-[#8ab4f8]" />
                      )}
                    </span>
                    <span>Hiển thị những việc cần làm đã hoàn tất</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-haspopup="dialog"
            title="Xem biểu đồ hoàn thành theo từng ngày"
            onClick={() => setPanel("week")}
            className="ios-press inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
          >
            <ChartColumn className="size-3.5" />
            Tiến độ tuần
          </button>

          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setPanel("import")}
            className="ios-press inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3 py-1.5 text-xs font-medium hover:bg-black/5 dark:border-white/25 dark:hover:bg-white/10"
          >
            <Import className="size-3.5" /> Nhập lịch AI
          </button>

          <button
            type="button"
            disabled={!data}
            title={`Copy lịch ngày ${selectedDate.split("-").reverse().join("/")}`}
            onClick={copyDaySchedule}
            className="ios-press inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3 py-1.5 text-xs font-medium hover:bg-black/5 disabled:opacity-50 dark:border-white/25 dark:hover:bg-white/10"
          >
            <Copy className="size-3.5" /> Copy lịch 1 ngày
          </button>
          <span role="status" className="empty:hidden text-xs font-medium">
            {copyMessage}
          </span>

          {/* Segmented Toggle: Calendar vs Tasks */}
          <div className="inline-flex rounded-full border border-black/15 dark:border-white/25 overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setDisplayMode("calendar");
                setShowDraft(false);
              }}
              title="Chế độ Lịch"
              className={`flex items-center justify-center px-3 py-1 transition ${
                displayMode === "calendar" && !showDraft
                  ? "bg-[#007aff] dark:bg-[#004a77] text-white dark:text-[#c2e7ff]"
                  : "bg-transparent text-[#5f6368] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
            </button>
            <div className="w-px bg-black/15 dark:bg-white/25" />
            <button
              type="button"
              onClick={() => {
                setDisplayMode("list");
                setShowDraft(false);
              }}
              title="Chế độ Việc cần làm"
              className={`flex items-center justify-center px-3 py-1 transition ${
                displayMode === "list" && !showDraft
                  ? "bg-[#007aff] dark:bg-[#004a77] text-white dark:text-[#c2e7ff]"
                  : "bg-transparent text-[#5f6368] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>
          </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="ios-press flex items-center gap-1 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] px-3.5 py-1 text-xs font-medium text-white shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm Daily Task
          </button>

          {/* Combined Settings + Color Picker Button (always far-right so popover never clips behind sidebar) */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label="Cài đặt hiển thị & màu nền lịch"
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              title="Cài đặt hiển thị & màu nền lịch"
              className={`ios-press rounded-full border p-1.5 transition ${
                settingsOpen
                  ? "border-[#007aff] dark:border-[#a8c7fa] bg-[#007aff]/10 dark:bg-[#a8c7fa]/15 text-[#007aff] dark:text-[#a8c7fa]"
                  : "border-black/15 dark:border-white/25 bg-white/80 dark:bg-[#3c4043]/60 text-[#5f6368] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-[#3c4043]"
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>

            {settingsOpen && (
              <div
                role="dialog"
                aria-label="Cài đặt hiển thị lịch"
                className="absolute right-0 top-full mt-1.5 z-40 w-72 max-h-[calc(100dvh-100px)] overflow-y-auto rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#282a2c] p-3.5 shadow-2xl space-y-3.5"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#9aa0a6]">
                  Cài đặt hiển thị
                </div>

                {/* Color mode & pastel swatches */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                    <span>Màu nền ô lịch</span>
                    <span className="text-[11px] text-[#86868b] dark:text-[#9aa0a6]">
                      {colorMode === "auto"
                        ? "Đa sắc"
                        : colorMode === "none"
                          ? "Không màu"
                          : "1 màu"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateColorMode("auto")}
                      className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        colorMode === "auto"
                          ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff] dark:border-[#8ab4f8] dark:bg-[#8ab4f8]/15 dark:text-[#bfdbfe]"
                          : "border-black/[0.08] dark:border-white/[0.12] text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <span>Đa sắc</span>
                      <span className="flex items-center -space-x-1">
                        {["#60a5fa", "#34d399", "#a78bfa", "#fb923c"].map((c) => (
                          <span
                            key={c}
                            className="h-2 w-2 rounded-full ring-1 ring-white dark:ring-[#282a2c]"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateColorMode("none")}
                      className={`flex items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        colorMode === "none"
                          ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff] dark:border-[#8ab4f8] dark:bg-[#8ab4f8]/15 dark:text-[#bfdbfe]"
                          : "border-black/[0.08] dark:border-white/[0.12] text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <Ban className="h-3 w-3" />
                      <span>Không màu</span>
                    </button>
                  </div>

                  <CalendarColorSwatches
                    selected={
                      colorMode === "auto" || colorMode === "none"
                        ? null
                        : colorMode
                    }
                    ringOffsetClass="dark:ring-offset-[#282a2c]"
                    onSelect={(id) => updateColorMode(id)}
                  />

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      <span>Kiểu viền</span>
                      <span className="text-[11px] text-[#86868b] dark:text-[#9aa0a6]">
                        {CALENDAR_BORDER_OPTIONS.find((o) => o.key === borderStyle)?.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] p-1">
                      {CALENDAR_BORDER_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updateBorderStyle(opt.key)}
                          className={`rounded-lg py-1 text-[11px] font-medium transition ${
                            borderStyle === opt.key
                              ? "bg-white dark:bg-[#004a77] text-[#007aff] dark:text-[#c2e7ff] shadow-xs font-semibold"
                              : "text-[#6e6e73] dark:text-[#9aa0a6] hover:text-[#1d1d1f] dark:hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setShowBulkColor(true);
                    }}
                    className="w-full rounded-xl bg-[#007aff]/10 dark:bg-[#8ab4f8]/15 px-3 py-1.5 text-xs font-semibold text-[#007aff] dark:text-[#bfdbfe] hover:bg-[#007aff]/20 dark:hover:bg-[#8ab4f8]/25 transition"
                  >
                    Gán màu hàng loạt…
                  </button>

                  {Object.keys(taskColors).length > 0 && (
                    <button
                      type="button"
                      onClick={resetAllTaskColors}
                      className="w-full rounded-xl border border-[#007aff]/30 bg-[#007aff]/[0.06] dark:bg-[#8ab4f8]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#007aff] dark:text-[#bfdbfe] hover:bg-[#007aff]/12 dark:hover:bg-[#8ab4f8]/20 transition"
                    >
                      Áp dụng chung cho tất cả (bỏ {Object.keys(taskColors).length} màu riêng)
                    </button>
                  )}
                </div>

                {/* Font size */}
                <div className="space-y-1.5 pt-2 border-t border-black/[0.06] dark:border-white/10">
                  <div className="flex items-center justify-between text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                    <span>Cỡ chữ lịch</span>
                    <span className="text-[11px] text-[#86868b] dark:text-[#9aa0a6]">
                      {calendarFontSize === "sm"
                        ? "Nhỏ"
                        : calendarFontSize === "md"
                          ? "Vừa"
                          : calendarFontSize === "lg"
                            ? "Lớn"
                            : "Rất lớn"}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] p-1">
                    {(
                      [
                        { key: "sm", label: "Nhỏ" },
                        { key: "md", label: "Vừa" },
                        { key: "lg", label: "Lớn" },
                        { key: "xl", label: "To" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => updateFontSize(opt.key)}
                        className={`rounded-lg py-1 text-[11px] font-medium transition ${
                          calendarFontSize === opt.key
                            ? "bg-white dark:bg-[#004a77] text-[#007aff] dark:text-[#c2e7ff] shadow-xs font-semibold"
                            : "text-[#6e6e73] dark:text-[#9aa0a6] hover:text-[#1d1d1f] dark:hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timeline vertical zoom / stretch */}
                <div className="space-y-1.5 pt-2 border-t border-black/[0.06] dark:border-white/10">
                  <div className="flex items-center justify-between text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                    <span>Độ giãn timeline</span>
                    <span className="text-[11px] text-[#86868b] dark:text-[#9aa0a6]">
                      {hourHeight}px/giờ
                    </span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={180}
                    step={4}
                    value={hourHeight}
                    onChange={(e) => updateHourHeight(Number(e.target.value))}
                    className="w-full accent-[#007aff] dark:accent-[#a8c7fa] cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] p-1">
                    {(
                      [
                        { val: 56, label: "Gọn" },
                        { val: 80, label: "Vừa" },
                        { val: 112, label: "Giãn" },
                        { val: 148, label: "Rộng" },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => updateHourHeight(preset.val)}
                        className={`rounded-lg py-1 text-[11px] font-medium transition ${
                          hourHeight === preset.val
                            ? "bg-white dark:bg-[#004a77] text-[#007aff] dark:text-[#c2e7ff] shadow-xs font-semibold"
                            : "text-[#6e6e73] dark:text-[#9aa0a6] hover:text-[#1d1d1f] dark:hover:text-white"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme toggle */}
                <div className="flex items-center justify-between pt-2 border-t border-black/[0.06] dark:border-white/10">
                  <span className="text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                    Giao diện
                  </span>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="ios-press inline-flex items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.08] dark:hover:bg-white/[0.14]"
                  >
                    {theme === "dark" ? (
                      <>
                        <Moon className="h-3.5 w-3.5 text-[#a8c7fa]" />
                        <span>Ban đêm</span>
                      </>
                    ) : (
                      <>
                        <Sun className="h-3.5 w-3.5 text-amber-500" />
                        <span>Ban ngày</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
      )}

      {/* Prompt to log learning record after completing linked Daily Task */}
      {journalPrompt && (
        <div className="mac-card rounded-2xl border-[#007aff]/30 bg-[#007aff]/[0.06] dark:bg-[#007aff]/[0.12] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#1d1d1f] dark:text-[#e3e3e3]">
            <Sparkles className="h-4 w-4 text-[#007aff] dark:text-[#8ab4f8] shrink-0" />
            <span>
              Bạn vừa hoàn thành ôn tập liên kết với{" "}
              <strong className="font-semibold">
                {journalPrompt.taskTitle}
              </strong>
              . Ghi nhận nhanh kết quả buổi học?
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setJournalPrompt(null)}
              className="rounded-xl px-3 py-1.5 text-xs font-medium text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10"
            >
              Để sau
            </button>
            <JournalTriggerButton
              prompt={journalPrompt}
              masteryLevels={masteryLevels}
              onDone={() => setJournalPrompt(null)}
            />
          </div>
        </div>
      )}

      {/* Main Content: Calendar Grid OR Tasks List */}
      {loadError && (
        <div role="alert" className="mac-card rounded-xl p-3 text-sm">
          Không tải được lịch.{" "}
          <button type="button" className="text-blue-500 underline" onClick={() => loadRange(true)}>
            Thử lại
          </button>
        </div>
      )}
      {showDraft ? (
        <DailyDraftPanel
          key={selectedDate}
          date={selectedDate}
          embedded
          onClose={() => setShowDraft(false)}
        />
      ) : (loading || isFetching) && !data ? (
        <div className="mac-card rounded-3xl p-8 text-center text-sm text-[#86868b] dark:text-[#9aa0a6]">
          Đang tải lịch ngày {selectedDate}...
        </div>
      ) : displayMode === "calendar" ? (
        <CalendarGrid
          granularity={granularity}
          fontSize={calendarFontSize}
          hourHeightOverride={hourHeight}
          selectedDate={selectedDate}
          todayDate={data?.today || todayDefault}
          dates={rangeInfo.dates}
          daysMap={daysMap}
          showWeekends={showWeekends}
          showDeclined={showDeclined}
          showCompleted={showCompleted}
          colorMode={colorMode}
          taskColors={taskColors}
          borderStyle={borderStyle}
          onSetTaskColor={updateTaskColor}
          onSelectDate={(d) => setSelectedDate(d)}
          onSwitchToDay={(d) => {
            setSelectedDate(d);
            setGranularity("day");
          }}
          onToggleOccurrence={toggleOccurrence}
          onEditTask={editItem}
          onBackfillTask={(tid, d) => handleBackfill(tid, d)}
        />
      ) : (
        <div className="space-y-2.5">
          {visibleListOccurrences.map((occ) => {
            const preset = resolveEventColor(occ.taskId, colorMode, taskColors);
            const isExpanded = Boolean(expandedOccIds[occ._id]);
            const hasNote = Boolean((noteDrafts[occ._id] ?? occ.note ?? "").trim());
            const hasChecks = Boolean(occ.checks && occ.checks.length > 0);
            const hasDetails = hasNote || hasChecks || Boolean(occ.taskSnapshot.notes);
            const colorPickerOpen = listColorTaskId === occ._id;

            return (
            <div
              key={occ._id}
              style={
                !occ.isCompleted
                  ? (getCalendarColorVars(preset) as React.CSSProperties)
                  : undefined
              }
              className={`relative rounded-2xl px-4 py-2.5 transition-colors ${
                borderStyle === "full" ? "border" : "border-0"
              } ${
                colorPickerOpen ? "z-30" : "z-0"
              } ${
                occ.isCompleted
                  ? "border-[#34c759]/40 bg-[#34c759]/12 dark:bg-[#2ea043]/18"
                  : "cal-event-tinted"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleOccurrence(occ)}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                      occ.isCompleted
                        ? "border-[#34c759] bg-[#34c759] text-white"
                        : "border-current/45 bg-white/60 dark:bg-transparent hover:bg-white/20"
                    }`}
                  >
                    {occ.isCompleted && (
                      <Check className="h-3 w-3 stroke-[3]" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {occ.taskSnapshot.startTime && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.06] dark:bg-white/[0.1] px-2 py-0.5 text-[11px] font-semibold">
                          <Clock className="h-3 w-3" />
                          {occ.taskSnapshot.startTime}
                          {occ.taskSnapshot.endTime
                            ? ` – ${occ.taskSnapshot.endTime}`
                            : ""}
                        </span>
                      )}
                      <span
                        className={`text-sm font-semibold ${
                          occ.isCompleted ? "line-through opacity-70" : ""
                        }`}
                      >
                        {occ.taskSnapshot.title}
                      </span>
                      <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#b0b5bc]">
                        {occ.taskSnapshot.workspaceName} /{" "}
                        {occ.taskSnapshot.listName}
                      </span>
                      {occ.isManualBackfill && (
                        <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#b25e00] dark:text-[#ffb340]">
                          Ghi nhận bổ sung
                        </span>
                      )}
                      {occ.relatedTasks && occ.relatedTasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/12 dark:bg-[#8ab4f8]/15 px-2 py-0.5 text-[11px] font-medium text-[#007aff] dark:text-[#bfdbfe]">
                          <BookOpen className="h-3 w-3" />
                          {occ.relatedTasks[0].title}
                        </span>
                      )}
                      {hasChecks && !isExpanded && (
                        <span className="rounded-full bg-black/[0.06] dark:bg-white/[0.1] px-2 py-0.5 text-[10.5px] font-medium tabular-nums">
                          {occ.checks.filter((c) => c.isCompleted).length}/{occ.checks.length}
                        </span>
                      )}
                    </div>

                    {/* Expanded details (notes + sub-checklist + daily note) */}
                    {isExpanded && (
                      <div className="mt-2 space-y-2">
                        {occ.taskSnapshot.notes && (
                          <p className="text-xs opacity-80">
                            {occ.taskSnapshot.notes}
                          </p>
                        )}
                        {hasChecks && (
                          <div className="space-y-1.5 rounded-xl bg-black/[0.04] dark:bg-black/20 p-2.5">
                            {occ.checks.map((chk) => (
                              <label
                                key={chk.checklistItemId}
                                className="flex items-center gap-2.5 text-xs cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={chk.isCompleted}
                                  onChange={() =>
                                    toggleSubCheck(
                                      occ,
                                      chk.checklistItemId,
                                      chk.isCompleted
                                    )
                                  }
                                  className="h-4 w-4 rounded accent-[#007aff]"
                                />
                                <span
                                  className={
                                    chk.isCompleted
                                      ? "line-through opacity-60"
                                      : ""
                                  }
                                >
                                  {chk.title}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                        <div className="space-y-1">
                          <input
                            value={noteDrafts[occ._id] ?? occ.note ?? ""}
                            onChange={(e) => {
                              setNoteDrafts((p) => ({
                                ...p,
                                [occ._id]: e.target.value,
                              }));
                              if (noteErrors[occ._id]) {
                                setNoteErrors((p) => {
                                  const next = { ...p };
                                  delete next[occ._id];
                                  return next;
                                });
                              }
                            }}
                            onBlur={() => saveOccurrenceNote(occ._id)}
                            placeholder="Ghi chú riêng cho ngày này..."
                            className="w-full rounded-xl bg-white/75 dark:bg-black/25 px-3 py-1.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3] placeholder:text-[#86868b] focus:bg-white dark:focus:bg-black/35 focus:outline-none"
                          />
                          {noteErrors[occ._id] && (
                            <div role="alert" className="flex items-center justify-between gap-2 px-1 text-[11px] text-red-500">
                              <span>{noteErrors[occ._id]}</span>
                              <button
                                type="button"
                                onClick={() => saveOccurrenceNote(occ._id)}
                                className="shrink-0 underline hover:opacity-80"
                              >
                                Thử lại
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row actions: expand/collapse + color swatch picker + edit */}
                <div data-list-color-root className="relative flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedOccIds((prev) => ({
                        ...prev,
                        [occ._id]: !isExpanded,
                      }))
                    }
                    title={isExpanded ? "Thu gọn chi tiết" : "Mở rộng ghi chú & checklist"}
                    aria-label={isExpanded ? "Thu gọn chi tiết" : "Mở rộng chi tiết"}
                    aria-expanded={isExpanded}
                    className={`relative rounded-lg p-1.5 transition hover:bg-black/[0.08] dark:hover:bg-white/[0.12] ${
                      isExpanded ? "bg-black/[0.06] dark:bg-white/[0.1]" : "opacity-65 hover:opacity-100"
                    }`}
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-150 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                    {hasDetails && !isExpanded && (
                      <span
                        aria-hidden
                        className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current opacity-80"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setListColorTaskId((curr) =>
                        curr === occ._id ? null : occ._id
                      )
                    }
                    title="Chọn màu cho task này"
                    aria-label={`Chọn màu cho ${occ.taskSnapshot.title}`}
                    className="rounded-lg p-1.5 opacity-65 hover:opacity-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition"
                  >
                    <Palette className="h-3.5 w-3.5" />
                  </button>

                  {colorPickerOpen && (
                    <div
                      role="dialog"
                      aria-label={`Chọn màu cho ${occ.taskSnapshot.title}`}
                      className="absolute right-0 top-full z-40 mt-1 w-48 rounded-2xl border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#202124] p-2.5 shadow-2xl space-y-2"
                    >
                      <div className="flex items-center justify-between text-[10.5px] text-[#6e6e73] dark:text-[#9aa0a6]">
                        <span>Màu nền</span>
                        {taskColors[occ.taskId] && (
                          <button
                            type="button"
                            onClick={() => {
                              updateTaskColor(occ.taskId, null);
                              setListColorTaskId(null);
                            }}
                            className="text-[#007aff] dark:text-[#8ab4f8] hover:underline"
                          >
                            Tự động
                          </button>
                        )}
                      </div>
                      <CalendarColorSwatches
                        selected={taskColors[occ.taskId] ?? null}
                        includeNone
                        columnsClass="grid-cols-5 gap-1.5"
                        onSelect={(id) => {
                          updateTaskColor(occ.taskId, id);
                          setListColorTaskId(null);
                        }}
                      />
                    </div>
                  )}

                  {!occ.parentArchived && (
                    <button
                      onClick={() => editItem(occ.taskId, occ.occurrenceDate)}
                      title="Sửa riêng ngày này hoặc mở mẫu lặp"
                      className="rounded-lg p-1.5 opacity-65 hover:opacity-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
            );
          })}

          {/* Future Planned Preview */}
          {data?.mode === "future" &&
            data.plannedTasks.map((pt) => (
              <div
                key={pt.taskId}
                className="mac-card rounded-2xl border-dashed p-4 opacity-80"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Clock className="h-4 w-4 text-[#86868b]" />
                    <div>
                      <p className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                        {pt.title}
                      </p>
                      <p className="text-xs text-[#86868b] dark:text-[#9aa0a6]">
                        {pt.startTime && (pt.startTime + (pt.endTime ? " – " + pt.endTime : "") + " · ")}
                        Dự kiến · {pt.workspaceName} /{" "}
                        {pt.listName}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => editItem(pt.taskId, selectedDate)}
                    className="rounded-xl px-2.5 py-1 text-xs font-medium text-[#007aff] dark:text-[#8ab4f8] hover:bg-[#007aff]/10"
                  >
                    Sửa lịch
                  </button>
                </div>
              </div>
            ))}

          {/* Past Missed Eligible Backfill */}
          {showDeclined &&
            data?.mode === "past" &&
            data.missedEligibleTasks.length > 0 && (
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.1] bg-white/70 dark:bg-[#1e1f20] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#6e6e73] dark:text-[#9aa0a6]">
                  Công việc chưa có bản ghi ngày {selectedDate} (bổ sung thủ
                  công nếu cần):
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.missedEligibleTasks.map((mt) => (
                    <button
                      key={mt._id}
                      onClick={() => handleBackfill(mt._id)}
                      className="ios-press rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#282a2c] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:border-[#007aff] hover:text-[#007aff] dark:hover:text-[#8ab4f8]"
                    >
                      + Ghi nhận: {mt.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {visibleListOccurrences.length === 0 &&
            (data?.plannedTasks.length ?? 0) === 0 &&
            (!showDeclined ||
              (data?.missedEligibleTasks.length ?? 0) === 0) && (
              <div className="mac-card rounded-3xl p-10 text-center space-y-2">
                <p className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                  Chưa có Daily Task nào cho ngày {selectedDate}
                </p>
                <p className="text-xs text-[#86868b] dark:text-[#9aa0a6]">
                  Bấm &ldquo;+ Thêm Daily Task&rdquo; để tạo thói quen lặp hằng
                  ngày hoặc theo thứ.
                </p>
              </div>
            )}
        </div>
      )}

      {dayEdit && (
        <EditDailyItem
          item={dayEdit}
          color={taskColors[dayEdit.taskId] ?? null}
          onChangeColor={(nextColor) => updateTaskColor(dayEdit.taskId, nextColor)}
          onClose={() => setDayEdit(null)}
          onTemplate={() => {
            setEditingTaskId(dayEdit.taskId);
            setDayEdit(null);
          }}
          onSaved={(fields) => {
            const { date, taskId } = dayEdit;
            const day = daysMap[date];
            const occurrences = day.occurrences.map((occ) => occ.taskId === taskId
              ? { ...occ, taskSnapshot: { ...occ.taskSnapshot, ...fields } }
              : occ);
            const plannedTasks = day.plannedTasks.map((pt) => pt.taskId === taskId ? { ...pt, ...fields } : pt);
            applySinglePayload(date, { ...day, occurrences, plannedTasks });
            setDayEdit(null);
            loadRange(true);
          }}
        />
      )}
      {panel === "import" && (
        <ScheduleImport
          date={selectedDate}
          initialScope={granularity === "month" ? "month" : granularity === "week" ? "week" : "day"}
          lists={lists}
          workspaces={workspaces}
          scopedListId={scopedListId}
          onClose={() => setPanel(null)}
          onApplied={(date) => {
            setPanel(null);
            fetchedAt.current.clear();
            if (date === selectedDate) loadRange(true);
            else setSelectedDate(date);
            onShellRefresh();
          }}
        />
      )}
      {panel === "week" && (
        <WeeklyProgress
          initialStart={getSundayOfWeek(selectedDate)}
          currentStart={getSundayOfWeek(todayDefault)}
          today={todayDefault}
          listId={scopedListId}
          todaySummary={daysMap[todayDefault]?.summary}
          onOpenDay={(date) => {
            setSelectedDate(date);
            setGranularity("day");
            setDisplayMode("list");
            setPanel(null);
          }}
          onClose={() => setPanel(null)}
        />
      )}

      {showCreate && (
        <DailyTaskModal
          workspaces={workspaces}
          lists={lists}
          defaultDate={selectedDate}
          defaultListId={scopedListId}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            loadRange(true);
            onShellRefresh();
          }}
        />
      )}

      {editingTaskId && (
        <DailyTaskDrawer
          taskId={editingTaskId}
          onClose={() => setEditingTaskId(null)}
          onUpdated={() => {
            loadRange(true);
            onShellRefresh();
          }}
        />
      )}

      {showBulkColor && (
        <BulkColorModal
          tasks={bulkColorTasks}
          colorMode={colorMode}
          taskColors={taskColors}
          onApplyBulk={applyBulkTaskColors}
          onSetSingle={updateTaskColor}
          onResetAll={resetAllTaskColors}
          onClose={() => setShowBulkColor(false)}
        />
      )}
    </div>
  );
}

function JournalTriggerButton({
  prompt,
  masteryLevels,
  onDone,
}: {
  prompt: {
    taskId: string;
    taskTitle: string;
    masteryLevel: number;
    workspaceId: string;
  };
  masteryLevels: MasteryLevelDTO[];
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="ios-press rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0066d6]"
      >
        Ghi buổi học ngay
      </button>
      {open && (
        <LearningRecordForm
          taskId={prompt.taskId}
          taskTitle={prompt.taskTitle}
          currentMastery={prompt.masteryLevel}
          workspaceId={prompt.workspaceId}
          masteryLevels={masteryLevels}
          onClose={() => {
            setOpen(false);
            onDone();
          }}
          onSaved={onDone}
        />
      )}
    </>
  );
}
