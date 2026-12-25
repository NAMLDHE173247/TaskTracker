"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Sparkles,
} from "lucide-react";
import type {
  DailyOccurrenceDTO,
  ListDTO,
  MasteryLevelDTO,
  WorkspaceDTO,
} from "@/types/tracker";
import { DailyTaskModal } from "./DailyTaskModal";
import { DailyTaskDrawer } from "./DailyTaskDrawer";
import { DailyTimeline, type TimelineItem } from "./DailyTimeline";
import { LearningRecordForm } from "./LearningRecordForm";
import type { TodaySummary } from "./ShellContext";

function shiftIsoDate(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

interface DailyApiResponse {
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
  const [displayMode, setDisplayMode] = useState<"timeline" | "list">("timeline");
  const [data, setData] = useState<DailyApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [journalPrompt, setJournalPrompt] = useState<{
    taskId: string;
    taskTitle: string;
    masteryLevel: number;
    workspaceId: string;
  } | null>(null);
  const dateCacheRef = useRef<Record<string, DailyApiResponse>>({});

  const applyPayload = useCallback(
    (dateStr: string, payload: DailyApiResponse) => {
      const cacheKey = `${scopedListId || "all"}:${dateStr}`;
      dateCacheRef.current[cacheKey] = payload;
      setData(payload);
      const drafts: Record<string, string> = {};
      for (const occ of payload.occurrences || []) {
        drafts[occ._id] = occ.note || "";
      }
      setNoteDrafts(drafts);
      if (!scopedListId && dateStr === (payload.today || todayDefault)) {
        onTodaySummaryChange?.(payload.summary);
      }
    },
    [scopedListId, todayDefault, onTodaySummaryChange]
  );

  const loadDaily = useCallback(
    async (dateStr: string, options?: { silent?: boolean }) => {
      const cacheKey = `${scopedListId || "all"}:${dateStr}`;
      const cached = dateCacheRef.current[cacheKey];
      if (cached && !options?.silent) {
        setData(cached);
        setLoading(false);
      }
      if (!cached && !options?.silent && !data) {
        setLoading(true);
      }
      if (!options?.silent) {
        setIsFetching(true);
      }

      try {
        const listParam = scopedListId ? `&listId=${scopedListId}` : "";
        let res: Response | null = null;
        let payload: DailyApiResponse | null = null;

        if (dateStr === todayDefault) {
          const matRes = await fetch("/api/daily/materialize", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              date: dateStr,
              listId: scopedListId,
              includeView: true,
            }),
          });
          if (matRes.ok) {
            const matJson = await matRes.json();
            if (matJson.dailyView) {
              res = matRes;
              payload = matJson.dailyView as DailyApiResponse;
            }
          }
        }

        if (!payload) {
          res = await fetch(`/api/daily?date=${dateStr}${listParam}`);
          payload = (await res.json()) as DailyApiResponse;

          if (
            res.ok &&
            payload.mode === "today" &&
            payload.pendingTaskIds?.length > 0
          ) {
            const matRes = await fetch("/api/daily/materialize", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                date: dateStr,
                listId: scopedListId,
                includeView: true,
              }),
            });
            if (matRes.ok) {
              const matJson = await matRes.json();
              if (matJson.dailyView) {
                payload = matJson.dailyView as DailyApiResponse;
              } else {
                res = await fetch(`/api/daily?date=${dateStr}${listParam}`);
                payload = (await res.json()) as DailyApiResponse;
              }
            }
          }
        }

        if (res?.ok && payload) {
          applyPayload(dateStr, payload);
        }
      } finally {
        setLoading(false);
        setIsFetching(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopedListId, applyPayload]
  );

  useEffect(() => {
    loadDaily(selectedDate);
  }, [selectedDate, loadDaily]);

  async function toggleOccurrence(occ: DailyOccurrenceDTO) {
    if (!data) return;
    const nextCompleted = !occ.isCompleted;
    const prevData = data;

    // Instant optimistic update (zero flash / zero wait)
    const optimisticOccurrences = data.occurrences.map((item) =>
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
      totalCount: data.summary.totalCount,
    };
    const optimisticData: DailyApiResponse = {
      ...data,
      occurrences: optimisticOccurrences,
      summary: optimisticSummary,
    };
    applyPayload(selectedDate, optimisticData);

    try {
      const res = await fetch(`/api/daily/${occ._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextCompleted }),
      });
      if (!res.ok) {
        applyPayload(selectedDate, prevData);
        return;
      }
      const json = await res.json();
      const updated = json.occurrence as DailyOccurrenceDTO;
      setData((curr) => {
        if (!curr) return curr;
        const merged = curr.occurrences.map((item) =>
          item._id === updated._id ? { ...item, ...updated } : item
        );
        const nextSummary = {
          completedCount: merged.filter((o) => o.isCompleted).length,
          totalCount: curr.summary.totalCount,
        };
        const nextState = { ...curr, occurrences: merged, summary: nextSummary };
        dateCacheRef.current[`${scopedListId || "all"}:${selectedDate}`] =
          nextState;
        if (!scopedListId && selectedDate === (curr.today || todayDefault)) {
          onTodaySummaryChange?.(nextSummary);
        }
        return nextState;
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
      applyPayload(selectedDate, prevData);
    }
  }

  async function toggleSubCheck(
    occ: DailyOccurrenceDTO,
    checklistItemId: string,
    currentVal: boolean
  ) {
    if (!data) return;
    const prevData = data;
    const nextCheckVal = !currentVal;

    // Instant optimistic update for sub-check & parent Daily completion
    const optimisticOccurrences = data.occurrences.map((item) => {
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
      totalCount: data.summary.totalCount,
    };
    applyPayload(selectedDate, {
      ...data,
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
        applyPayload(selectedDate, prevData);
        return;
      }
      const json = await res.json();
      const updated = json.occurrence as DailyOccurrenceDTO;
      setData((curr) => {
        if (!curr) return curr;
        const merged = curr.occurrences.map((item) =>
          item._id === updated._id ? { ...item, ...updated } : item
        );
        const nextSummary = {
          completedCount: merged.filter((o) => o.isCompleted).length,
          totalCount: curr.summary.totalCount,
        };
        const nextState = { ...curr, occurrences: merged, summary: nextSummary };
        dateCacheRef.current[`${scopedListId || "all"}:${selectedDate}`] =
          nextState;
        if (!scopedListId && selectedDate === (curr.today || todayDefault)) {
          onTodaySummaryChange?.(nextSummary);
        }
        return nextState;
      });
    } catch {
      applyPayload(selectedDate, prevData);
    }
  }

  async function saveOccurrenceNote(occId: string) {
    await fetch(`/api/daily/${occId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: noteDrafts[occId] ?? "" }),
    });
  }

  async function handleBackfill(taskId: string) {
    const res = await fetch("/api/daily/backfill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, date: selectedDate }),
    });
    if (res.ok) {
      await loadDaily(selectedDate);
    }
  }

  const completed = data?.summary.completedCount ?? 0;
  const total = data?.summary.totalCount ?? 0;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            Daily Tasks
          </h1>
          <p className="text-sm text-[#6e6e73] mt-0.5">
            {data?.mode === "past"
              ? "Lịch sử ngày cũ (snapshot độc lập — không bị thay đổi khi sửa task gốc)"
              : data?.mode === "future"
                ? "Dự kiến cho ngày tương lai (chưa tạo bản ghi thực hiện)"
                : "Công việc và thói quen hôm nay — mỗi ngày một bản ghi riêng"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-black/[0.05] p-1">
            <button
              type="button"
              onClick={() => setDisplayMode("timeline")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                displayMode === "timeline"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Lịch theo giờ
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode("list")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                displayMode === "list"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Danh sách
            </button>
          </div>

          <button
            onClick={() => setShowCreate(true)}
            className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6]"
          >
            <Plus className="h-4 w-4" />
            Thêm Daily Task
          </button>
        </div>
      </div>

      {/* Date Navigator & Summary Card */}
      <div className="mac-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 rounded-2xl bg-[#f5f5f7] p-1">
            <button
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
              className="ios-press rounded-xl p-2 text-[#1d1d1f] hover:bg-white"
              title="Ngày trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 px-2">
              <Calendar className="h-4 w-4 text-[#007aff]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="bg-transparent text-sm font-semibold text-[#1d1d1f] focus:outline-none"
              />
            </div>
            <button
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
              className="ios-press rounded-xl p-2 text-[#1d1d1f] hover:bg-white"
              title="Ngày sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {selectedDate !== (data?.today || todayDefault) && (
              <button
                onClick={() => setSelectedDate(data?.today || todayDefault)}
                className="ios-press rounded-xl bg-black/[0.05] px-3 py-1.5 text-xs font-medium text-[#007aff] hover:bg-black/10"
              >
                Về hôm nay
              </button>
            )}
            {isFetching && data && (
              <span className="text-[11px] font-medium text-[#86868b] animate-pulse">
                Đang đồng bộ...
              </span>
            )}
            <span className="rounded-full bg-[#34c759]/12 px-3 py-1 text-xs font-semibold text-[#248a3d]">
              Hoàn thành {completed}/{total} công việc ({percent}%)
            </span>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
          <div
            className="h-full rounded-full bg-[#34c759] transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Prompt to log learning record after completing linked Daily Task */}
      {journalPrompt && (
        <div className="mac-card rounded-2xl border-[#007aff]/30 bg-[#007aff]/[0.04] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <Sparkles className="h-4 w-4 text-[#007aff] shrink-0" />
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
              className="rounded-xl px-3 py-1.5 text-xs font-medium text-[#6e6e73] hover:bg-black/5"
            >
              Để sau
            </button>
            <button
              onClick={() => {
                // Opens LearningRecordForm directly
                setJournalPrompt((prev) => (prev ? { ...prev } : null));
              }}
              className="hidden"
            />
            <JournalTriggerButton
              prompt={journalPrompt}
              masteryLevels={masteryLevels}
              onDone={() => setJournalPrompt(null)}
            />
          </div>
        </div>
      )}

      {/* Main List or Timeline */}
      {loading && !data ? (
        <div className="mac-card rounded-3xl p-8 text-center text-sm text-[#86868b]">
          Đang tải danh sách ngày {selectedDate}...
        </div>
      ) : displayMode === "timeline" ? (
        <DailyTimeline
          isToday={selectedDate === (data?.today || todayDefault)}
          onToggleOccurrence={toggleOccurrence}
          onEditTask={(tid) => setEditingTaskId(tid)}
          items={[
            ...(data?.occurrences || []).map(
              (occ): TimelineItem => ({
                id: occ._id,
                taskId: occ.taskId,
                title: occ.taskSnapshot.title,
                startTime: occ.taskSnapshot.startTime,
                endTime: occ.taskSnapshot.endTime,
                isCompleted: occ.isCompleted,
                occurrence: occ,
              })
            ),
            ...(data?.mode === "future"
              ? (data.plannedTasks || []).map(
                  (pt): TimelineItem => ({
                    id: `plan-${pt.taskId}`,
                    taskId: pt.taskId,
                    title: pt.title,
                    startTime: pt.startTime,
                    endTime: pt.endTime,
                    isCompleted: false,
                    isPlanned: true,
                  })
                )
              : []),
          ]}
        />
      ) : (
        <div className="space-y-3">
          {(data?.occurrences || []).map((occ) => (
            <div
              key={occ._id}
              className="mac-card rounded-2xl p-4 transition hover:border-black/[0.12]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleOccurrence(occ)}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                      occ.isCompleted
                        ? "border-[#34c759] bg-[#34c759] text-white"
                        : "border-black/20 bg-white hover:border-[#007aff]"
                    }`}
                  >
                    {occ.isCompleted && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {occ.taskSnapshot.startTime && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#007aff]">
                          <Clock className="h-3 w-3" />
                          {occ.taskSnapshot.startTime}
                          {occ.taskSnapshot.endTime
                            ? ` – ${occ.taskSnapshot.endTime}`
                            : ""}
                        </span>
                      )}
                      <span
                        className={`text-sm font-semibold ${
                          occ.isCompleted
                            ? "line-through text-[#86868b]"
                            : "text-[#1d1d1f]"
                        }`}
                      >
                        {occ.taskSnapshot.title}
                      </span>
                      <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-[#6e6e73]">
                        {occ.taskSnapshot.workspaceName} / {occ.taskSnapshot.listName}
                      </span>
                      {occ.isManualBackfill && (
                        <span className="rounded-full bg-[#ff9500]/12 px-2 py-0.5 text-[10px] font-semibold text-[#b25e00]">
                          Ghi nhận bổ sung
                        </span>
                      )}
                      {occ.relatedTasks && occ.relatedTasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#007aff]">
                          <BookOpen className="h-3 w-3" />
                          {occ.relatedTasks[0].title}
                        </span>
                      )}
                    </div>

                    {occ.taskSnapshot.notes && (
                      <p className="text-xs text-[#6e6e73]">
                        {occ.taskSnapshot.notes}
                      </p>
                    )}

                    {/* Per-day sub-checklist */}
                    {occ.checks && occ.checks.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 rounded-xl bg-[#f5f5f7] p-2.5">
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
                                  ? "line-through text-[#86868b]"
                                  : "text-[#1d1d1f]"
                              }
                            >
                              {chk.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}

                    {/* Daily note */}
                    <div className="pt-1.5">
                      <input
                        value={noteDrafts[occ._id] ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((p) => ({
                            ...p,
                            [occ._id]: e.target.value,
                          }))
                        }
                        onBlur={() => saveOccurrenceNote(occ._id)}
                        placeholder="Ghi chú riêng cho ngày này..."
                        className="w-full rounded-xl bg-[#f5f5f7]/70 px-3 py-1.5 text-xs text-[#1d1d1f] placeholder:text-[#aeaeb2] focus:bg-[#f5f5f7] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {!occ.parentArchived && (
                  <button
                    onClick={() => setEditingTaskId(occ.taskId)}
                    title="Chỉnh sửa mẫu Daily Task & lịch lặp"
                    className="rounded-xl p-1.5 text-[#86868b] hover:bg-black/5 hover:text-[#1d1d1f]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}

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
                      <p className="text-sm font-medium text-[#1d1d1f]">
                        {pt.title}
                      </p>
                      <p className="text-xs text-[#86868b]">
                        Dự kiến ({pt.frequency}) · {pt.workspaceName} /{" "}
                        {pt.listName}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingTaskId(pt.taskId)}
                    className="rounded-xl px-2.5 py-1 text-xs font-medium text-[#007aff] hover:bg-[#007aff]/10"
                  >
                    Sửa lịch
                  </button>
                </div>
              </div>
            ))}

          {/* Past Missed Eligible Backfill */}
          {data?.mode === "past" && data.missedEligibleTasks.length > 0 && (
            <div className="rounded-2xl border border-black/[0.06] bg-white/70 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#6e6e73]">
                Công việc chưa có bản ghi ngày {selectedDate} (bổ sung thủ công nếu cần):
              </p>
              <div className="flex flex-wrap gap-2">
                {data.missedEligibleTasks.map((mt) => (
                  <button
                    key={mt._id}
                    onClick={() => handleBackfill(mt._id)}
                    className="ios-press rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:border-[#007aff] hover:text-[#007aff]"
                  >
                    + Ghi nhận: {mt.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(data?.occurrences.length ?? 0) === 0 &&
            (data?.plannedTasks.length ?? 0) === 0 &&
            (data?.missedEligibleTasks.length ?? 0) === 0 && (
              <div className="mac-card rounded-3xl p-10 text-center space-y-2">
                <p className="text-sm font-medium text-[#1d1d1f]">
                  Chưa có Daily Task nào cho ngày {selectedDate}
                </p>
                <p className="text-xs text-[#86868b]">
                  Bấm &ldquo;+ Thêm Daily Task&rdquo; để tạo thói quen lặp hằng ngày hoặc theo thứ.
                </p>
              </div>
            )}
        </div>
      )}

      {showCreate && (
        <DailyTaskModal
          workspaces={workspaces}
          lists={lists}
          defaultDate={selectedDate}
          defaultListId={scopedListId}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            loadDaily(selectedDate, { silent: true });
            onShellRefresh();
          }}
        />
      )}

      {editingTaskId && (
        <DailyTaskDrawer
          taskId={editingTaskId}
          onClose={() => setEditingTaskId(null)}
          onUpdated={() => {
            loadDaily(selectedDate, { silent: true });
            onShellRefresh();
          }}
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
