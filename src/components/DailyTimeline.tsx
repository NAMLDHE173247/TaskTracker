"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, Clock, Edit3 } from "lucide-react";
import type { DailyOccurrenceDTO } from "@/types/tracker";

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function getVietnamNowMinutes(): { minutes: number; label: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return {
    minutes: h * 60 + m,
    label: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
  };
}

export interface TimelineItem {
  id: string;
  taskId: string;
  title: string;
  startTime: string | null;
  endTime: string | null;
  isCompleted: boolean;
  isPlanned?: boolean;
  occurrence?: DailyOccurrenceDTO;
}

export function DailyTimeline({
  items,
  isToday,
  onToggleOccurrence,
  onEditTask,
}: {
  items: TimelineItem[];
  isToday: boolean;
  onToggleOccurrence?: (occ: DailyOccurrenceDTO) => void;
  onEditTask: (taskId: string) => void;
}) {
  const [nowInfo, setNowInfo] = useState(getVietnamNowMinutes);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowInfo(getVietnamNowMinutes());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const sorted = useMemo(() => {
    return [...items].sort((a, b) => {
      const ta = a.startTime || "99:99";
      const tb = b.startTime || "99:99";
      return ta.localeCompare(tb);
    });
  }, [items]);

  // Determine where the red "current time" marker sits in the list
  const redInsertIndex = useMemo(() => {
    if (!isToday) return -1;
    const nowM = nowInfo.minutes;
    const idx = sorted.findIndex((it) => {
      if (!it.startTime) return false;
      const startM = toMinutes(it.startTime);
      const endM = it.endTime ? toMinutes(it.endTime) : startM + 30;
      return nowM < endM;
    });
    return idx === -1 ? sorted.length : idx;
  }, [sorted, isToday, nowInfo.minutes]);

  // Day progress percentage across waking hours (06:00 -> 23:00)
  const dayStart = 6 * 60;
  const dayEnd = 23 * 60;
  const dayPercent = Math.min(
    100,
    Math.max(
      0,
      Math.round(((nowInfo.minutes - dayStart) / (dayEnd - dayStart)) * 100)
    )
  );

  if (sorted.length === 0) {
    return (
      <div className="mac-card rounded-3xl p-10 text-center space-y-2">
        <p className="text-sm font-medium text-[#1d1d1f]">
          Chưa có Daily Task nào cho ngày này
        </p>
        <p className="text-xs text-[#86868b]">
          Bấm &ldquo;+ Thêm Daily Task&rdquo; để tạo thói quen mới.
        </p>
      </div>
    );
  }

  function renderRedTimeDivider() {
    return (
      <div
        key="__red_now_line"
        className="relative flex items-center gap-3 py-1.5 select-none"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff3b30] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          Bây giờ · {nowInfo.label}
        </span>
        <div className="h-[2px] flex-1 rounded-full bg-[#ff3b30]" />
      </div>
    );
  }

  return (
    <div className="mac-card rounded-3xl overflow-hidden">
      {/* Top Bar: Current Time & Day Progress */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] bg-[#f5f5f7]/70 px-5 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1d1d1f]">
          <Clock className="h-4 w-4 text-[#007aff]" />
          <span>Lịch trình trong ngày (GMT+7)</span>
        </div>

        {isToday && (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff3b30]">
              <span className="h-2 w-2 rounded-full bg-[#ff3b30] animate-pulse" />
              Hiện tại: {nowInfo.label}
            </span>
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#6e6e73]">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-black/[0.08]">
                <div
                  className="h-full rounded-full bg-[#ff3b30] transition-all"
                  style={{ width: `${dayPercent}%` }}
                />
              </div>
              <span>{dayPercent}% ngày</span>
            </div>
          </div>
        )}
      </div>

      {/* Compact Vertical Agenda Rows */}
      <div className="divide-y divide-black/[0.045] px-4 py-2">
        {sorted.map((it, idx) => {
          const startM = it.startTime ? toMinutes(it.startTime) : null;
          const endM = it.endTime
            ? toMinutes(it.endTime)
            : startM !== null
              ? startM + 30
              : null;

          const isOngoing =
            isToday &&
            startM !== null &&
            endM !== null &&
            nowInfo.minutes >= startM &&
            nowInfo.minutes < endM;

          const isOverdue =
            isToday &&
            !it.isCompleted &&
            endM !== null &&
            nowInfo.minutes >= endM;

          const related = it.occurrence?.relatedTasks ?? [];
          const noteText = it.occurrence?.note || it.occurrence?.taskSnapshot.notes;

          return (
            <div key={it.id}>
              {isToday && redInsertIndex === idx && renderRedTimeDivider()}

              <div
                className={`group my-1 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 transition ${
                  isOngoing
                    ? "bg-[#007aff]/[0.07] ring-1 ring-[#007aff]/30"
                    : it.isCompleted
                      ? "bg-[#34c759]/[0.05]"
                      : "hover:bg-[#f5f5f7]"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {/* Checkbox with generous hit target */}
                  {!it.isPlanned && it.occurrence && onToggleOccurrence ? (
                    <button
                      type="button"
                      onClick={() => onToggleOccurrence(it.occurrence!)}
                      aria-label={`Đánh dấu ${it.title}`}
                      className="ios-press flex h-8 w-8 -ml-1.5 shrink-0 items-center justify-center rounded-full hover:bg-black/[0.04]"
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                          it.isCompleted
                            ? "border-[#34c759] bg-[#34c759] text-white"
                            : isOngoing
                              ? "border-[#007aff] bg-white"
                              : "border-black/20 bg-white group-hover:border-[#007aff]"
                        }`}
                      >
                        {it.isCompleted && (
                          <Check className="h-3 w-3 stroke-[3]" />
                        )}
                      </span>
                    </button>
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 text-[#86868b]" />
                  )}

                  {/* Time Slot Column */}
                  <div className="w-28 shrink-0 font-mono text-xs tabular-nums">
                    {it.startTime ? (
                      <span
                        className={`font-semibold ${
                          isOngoing
                            ? "text-[#007aff]"
                            : it.isCompleted
                              ? "text-[#86868b]"
                              : "text-[#48484a]"
                        }`}
                      >
                        {it.startTime}
                        {it.endTime ? ` – ${it.endTime}` : ""}
                      </span>
                    ) : (
                      <span className="text-[#aeaeb2]">Chưa xếp giờ</span>
                    )}
                  </div>

                  {/* Title + Context Pills */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          it.isCompleted
                            ? "line-through text-[#86868b]"
                            : "text-[#1d1d1f]"
                        }`}
                      >
                        {it.title}
                      </span>

                      {isOngoing && (
                        <span className="rounded-full bg-[#007aff] px-2 py-0.5 text-[10px] font-semibold text-white">
                          Đang diễn ra
                        </span>
                      )}

                      {isOverdue && (
                        <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#b25e00]">
                          Đã qua giờ
                        </span>
                      )}

                      {related.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#5856d6]/10 px-2 py-0.5 text-[11px] font-medium text-[#5856d6]">
                          <BookOpen className="h-3 w-3" />
                          {related[0].title}
                        </span>
                      )}
                    </div>

                    {noteText && (
                      <p className="text-xs text-[#86868b] truncate mt-0.5">
                        {noteText}
                      </p>
                    )}
                  </div>
                </div>

                {/* Edit trigger */}
                <button
                  type="button"
                  onClick={() => onEditTask(it.taskId)}
                  title="Chỉnh sửa khung giờ & lịch lặp"
                  className="rounded-xl p-1.5 text-[#86868b] opacity-40 group-hover:opacity-100 hover:bg-black/5 hover:text-[#1d1d1f] transition"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}

        {isToday && redInsertIndex === sorted.length && renderRedTimeDivider()}
      </div>
    </div>
  );
}
