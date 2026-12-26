"use client";

import { useEffect, useState } from "react";
import { ChartColumn, ChevronLeft, ChevronRight } from "lucide-react";
import { shiftDateString } from "@/lib/domain/dates";
import { DailyDialog } from "./DailyDialog";
import type { TodaySummary } from "./ShellContext";

const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function formatDate(iso: string, year = false) {
  const [y, m, d] = iso.split("-");
  return year ? `${d}/${m}/${y}` : `${d}/${m}`;
}

export function WeeklyProgress({
  initialStart, currentStart, today, listId, todaySummary, onOpenDay, onClose,
}: {
  initialStart: string;
  currentStart: string;
  today: string;
  listId?: string;
  todaySummary?: TodaySummary;
  onOpenDay: (date: string) => void;
  onClose: () => void;
}) {
  const [start, setStart] = useState(initialStart);
  const end = shiftDateString(start, 6);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    start: string;
    summaries?: Record<string, TodaySummary>;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const params = new URLSearchParams({ startDate: start, endDate: end, summary: "true" });
      if (listId) params.set("listId", listId);
      try {
        const res = await fetch("/api/daily/range?" + params, { signal: controller.signal });
        if (!res.ok) throw new Error("Summary unavailable");
        const { summaries } = await res.json();
        if (!controller.signal.aborted) setResult({ start, summaries });
      } catch {
        if (!controller.signal.aborted) setResult({ start });
      }
    }
    load();
    return () => controller.abort();
  }, [start, end, listId, attempt]);

  const days = labels.map((label, index) => {
    const date = shiftDateString(start, index);
    const future = date > today;
    const counts = date === today && todaySummary ? todaySummary : result?.summaries?.[date];
    const total = future ? 0 : counts?.totalCount ?? 0;
    const done = future ? 0 : counts?.completedCount ?? 0;
    const percent = total ? Math.round(100 * done / total) : null;
    return { date, label, total, done, percent, future };
  });
  const total = days.reduce((sum, day) => sum + day.total, 0);
  const done = days.reduce((sum, day) => sum + day.done, 0);
  const navClass = "rounded-full border border-[var(--border-hairline)] p-2 hover:bg-blue-500/10";

  return (
    <DailyDialog title="Tiến độ tuần" icon={<ChartColumn className="size-5" />} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium sm:text-sm">
        <button type="button" aria-label="Tuần trước" className={navClass}
          onClick={() => setStart(shiftDateString(start, -7))}><ChevronLeft className="size-4" /></button>
        <span aria-live="polite">
          {formatDate(start, start.slice(0, 4) !== end.slice(0, 4))} – {formatDate(end, true)}
        </span>
        <button type="button" aria-label="Tuần sau" className={navClass}
          onClick={() => setStart(shiftDateString(start, 7))}><ChevronRight className="size-4" /></button>
        <button type="button" onClick={() => setStart(currentStart)} disabled={start === currentStart}
          className="ml-auto rounded-full bg-blue-500/10 px-3 py-2 text-xs text-blue-700 disabled:opacity-60 dark:text-blue-300">
          Tuần này
        </button>
      </div>

      {result?.start !== start ? (
        <p role="status" className="grid h-72 place-items-center text-sm">Đang tải tiến độ…</p>
      ) : !result.summaries ? (
        <div role="alert" className="py-14 text-center text-sm">
          Không tải được tiến độ.{" "}
          <button type="button" className="text-blue-500 underline"
            onClick={() => { setResult(null); setAttempt((value) => value + 1); }}>Thử lại</button>
        </div>
      ) : (
        <>
          <div className="my-5 flex items-baseline gap-2 text-sm">
            {total ? (
              <>
                <strong className="text-3xl font-semibold tracking-tight text-blue-600 dark:text-blue-300">
                  {Math.round(100 * done / total)}%
                </strong>
                <span>Đã hoàn thành {done}/{total} việc</span>
              </>
            ) : start > today ? "Tuần này chưa bắt đầu." : "Chưa có công việc được ghi nhận."}
          </div>

          <div className="relative ml-8 mt-8 text-[10px] tabular-nums sm:ml-10 sm:text-xs">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 sm:h-48">
              {[0, 25, 50, 75, 100].map((tick) => (
                <div key={tick} className="absolute inset-x-0 border-t border-[var(--border-hairline)]" style={{ bottom: tick + "%" }}>
                  <span className="absolute right-full -translate-y-1/2 pr-1.5 text-[var(--text-secondary)]">{tick}%</span>
                </div>
              ))}
            </div>
            <div className="relative grid grid-cols-7">
              {days.map(({ date, label, percent, total, done, future }) => (
                <button
                  key={date}
                  type="button"
                  onClick={() => onOpenDay(date)}
                  aria-label={`Mở ngày ${formatDate(date, true)}, ${future ? "chưa đến" : total ? `hoàn thành ${done}/${total} việc, ${percent}%` : "không có việc"}`}
                  className="group flex min-w-0 flex-col items-center rounded-xl hover:bg-blue-500/5 focus-visible:outline-blue-500"
                >
                  <span className="relative flex h-40 w-[60%] max-w-12 items-end justify-center sm:h-48">
                    {percent !== null ? (
                      <>
                        <span className="absolute mb-1 font-semibold" style={{ bottom: percent + "%" }}>{percent}%</span>
                        <span className={`w-full min-h-[2px] rounded-t-md group-hover:brightness-110 ${
                          done === total ? "bg-emerald-500" : "bg-[#007aff] dark:bg-[#69a9ff]"
                        }`} style={{ height: percent + "%" }} />
                      </>
                    ) : (
                      <span className="mb-1 text-[var(--text-secondary)]">—</span>
                    )}
                  </span>
                  <span className={`mt-2 rounded-full px-1.5 py-0.5 font-semibold ${date === today ? "bg-[#007aff] text-white" : ""}`}>{label}</span>
                  <span className="my-1 text-[var(--text-secondary)]">{formatDate(date)}</span>
                  <span className="font-medium">{future ? "Sắp tới" : total ? `${done}/${total}` : "—"}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-5 text-[var(--text-secondary)]">
            Chọn một cột để mở ngày đó. Tỷ lệ chỉ tính các việc đã ghi nhận đến hôm nay. Dấu gạch ngang biểu thị ngày chưa có dữ liệu.
          </p>
        </>
      )}
    </DailyDialog>
  );
}
