"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Import, Layers } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { diffDays } from "@/lib/domain/dates";
import {
  schedulePeriod, schedulePrompt,
  type ScheduleChange, type ScheduleFields, type SchedulePromptMode, type ScheduleScope,
} from "@/lib/domain/schedule";
import type { ListDTO, WorkspaceDTO } from "@/types/tracker";
import { DailyDialog } from "./DailyDialog";

const scopes: Record<ScheduleScope, string> = {
  day: "Ngày",
  week: "Tuần",
  month: "Tháng",
  custom: "Tùy chỉnh",
};
const actions = { create: "Thêm", update: "Sửa", skip: "Bỏ qua" };
const SOURCE_LISTS_STORAGE_KEY = "tasktracker.scheduleImport.sourceListIds";

function describeItem(row: ScheduleFields) {
  return [row.startTime, row.endTime].filter(Boolean).join("–") + " " + row.title;
}

export function ScheduleImport({
  date: initialDate, initialScope, lists, workspaces, scopedListId, onClose, onApplied,
}: {
  date: string;
  initialScope: ScheduleScope;
  lists: ListDTO[];
  workspaces: WorkspaceDTO[];
  scopedListId?: string;
  onClose: () => void;
  onApplied: (date: string) => void;
}) {
  const activeWorkspaces = useMemo(
    () => workspaces.filter((w) => !w.isArchived),
    [workspaces]
  );
  const available = useMemo(
    () =>
      lists.filter(
        (l) =>
          !l.isArchived &&
          (!scopedListId || l._id === scopedListId) &&
          activeWorkspaces.some((w) => w._id === l.workspaceId)
      ),
    [lists, scopedListId, activeWorkspaces]
  );
  const goalLists = useMemo(
    () =>
      lists.filter(
        (l) =>
          !l.isArchived &&
          l.defaultView !== "daily" &&
          activeWorkspaces.some((w) => w._id === l.workspaceId)
      ),
    [lists, activeWorkspaces]
  );

  const [listId, setListId] = useState(
    scopedListId || available.find((l) => l.defaultView === "daily")?._id || available[0]?._id || ""
  );
  const [mode, setMode] = useState<SchedulePromptMode>("daily");
  const [scope, setScope] = useState<ScheduleScope>(initialScope);
  const [date, setDate] = useState(initialDate);
  const initialPeriod = schedulePeriod(initialDate, initialScope);
  const [customStart, setCustomStart] = useState(initialPeriod.start);
  const [customEnd, setCustomEnd] = useState(initialPeriod.end);
  const [sourceListIds, setSourceListIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(SOURCE_LISTS_STORAGE_KEY) || "[]");
      if (Array.isArray(saved)) {
        return saved.filter((id): id is string => typeof id === "string");
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return [];
  });
  const [instruction, setInstruction] = useState("");
  const [prompt, setPrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [workspaceStats, setWorkspaceStats] = useState<{ included: number; total: number } | null>(null);
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<{ changes: ScheduleChange[]; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const validSourceListIds = useMemo(
    () => sourceListIds.filter((id) => goalLists.some((l) => l._id === id)),
    [sourceListIds, goalLists]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(SOURCE_LISTS_STORAGE_KEY, JSON.stringify(validSourceListIds));
    } catch {
      // Ignore storage errors
    }
  }, [validSourceListIds]);

  const { start, end } = schedulePeriod(date, scope, customStart, customEnd);
  const rangeDays = diffDays(start, end) + 1;
  const rangeError = rangeDays > 31 ? "Khoảng thời gian tối đa là 31 ngày." : "";
  const count = preview?.changes.filter((c) => c.action !== "skip").length ?? 0;

  function reset() {
    setPrompt("");
    setCopied(false);
    setWorkspaceStats(null);
    setPreview(null);
    setError("");
  }

  function handleScopeChange(nextScope: ScheduleScope) {
    if (nextScope === "custom" && scope !== "custom") {
      setCustomStart(start);
      setCustomEnd(end);
    }
    setScope(nextScope);
    reset();
  }

  function handleCustomStartChange(nextStart: string) {
    if (!nextStart) return;
    setCustomStart(nextStart);
    if (nextStart > customEnd) {
      setCustomEnd(nextStart);
    }
    reset();
  }

  function handleCustomEndChange(nextEnd: string) {
    if (!nextEnd) return;
    if (nextEnd < customStart) {
      setCustomStart(nextEnd);
    }
    setCustomEnd(nextEnd);
    reset();
  }

  function toggleSourceList(id: string) {
    setSourceListIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    reset();
  }

  async function request(action: "read" | "preview" | "apply") {
    if (rangeError) {
      setError(rangeError);
      return;
    }
    if (action === "read" && mode === "workspace_sync" && !validSourceListIds.length) {
      setError("Hãy chọn ít nhất 1 danh sách mục tiêu dài hạn từ Workspace.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let items;
      if (action !== "read") {
        try {
          const parsed = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/, ""));
          items = Array.isArray(parsed) ? parsed : parsed.items;
        } catch {
          throw new Error("JSON không hợp lệ. Hãy dán nguyên phần JSON được trả về.");
        }
        if (!Array.isArray(items) || !items.length) throw new Error("Không có mục nào để nhập.");
      }
      const res = await fetch("/api/daily/schedule", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          date,
          listId,
          scope,
          ...(scope === "custom" ? { startDate: start, endDate: end } : {}),
          ...(action === "read" && mode === "workspace_sync" ? { sourceListIds: validSourceListIds } : {}),
          items,
          token: preview?.token,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        if (res.status === 409) setPreview(null);
        throw new Error(result.error || "Không xử lý được lịch.");
      }
      if (action === "read") {
        const goals = mode === "workspace_sync" ? (result.workspaceGoals ?? []) : undefined;
        if (mode === "workspace_sync") {
          setWorkspaceStats({
            included: result.workspaceTaskIncluded ?? goals?.length ?? 0,
            total: result.workspaceTaskTotal ?? goals?.length ?? 0,
          });
        }
        const text = schedulePrompt(start, end, result.rows, instruction, goals);
        setPrompt(text);
        setCopied(await copyTextToClipboard(text));
      } else if (action === "preview") {
        setPreview(result);
      } else {
        onApplied(preview?.changes.find((row) => row.action !== "skip")?.date || date);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không kết nối được máy chủ.");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-2.5 text-sm focus:outline-blue-500";
  return (
    <DailyDialog title="Nhập và sửa lịch bằng AI" icon={<Import className="size-5" />}
      onClose={() => { if (!busy) onClose(); }}>
      {!available.length ? <p className="text-sm">Tạo danh sách trong Workspace trước khi nhập lịch.</p> : (
        <fieldset disabled={busy} className="min-w-0 space-y-3.5 text-xs">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-surface-elevated)] p-1">
            <button
              type="button"
              aria-pressed={mode === "daily"}
              onClick={() => { setMode("daily"); reset(); }}
              className={`rounded-xl px-3 py-2 font-medium transition ${
                mode === "daily" ? "bg-[#0b57d0] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Chỉ sửa lịch Daily
            </button>
            <button
              type="button"
              aria-pressed={mode === "workspace_sync"}
              onClick={() => { setMode("workspace_sync"); reset(); }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-medium transition ${
                mode === "workspace_sync" ? "bg-[#0b57d0] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Layers className="size-3.5" />
              Workspace → Daily
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <select aria-label="Danh sách đích" className={input} value={listId}
              onChange={(e) => { setListId(e.target.value); reset(); }}>
              {available.map((l) => (
                <option key={l._id} value={l._id}>{workspaces.find((w) => w._id === l.workspaceId)?.name} / {l.name}</option>
              ))}
            </select>
            {scope !== "custom" ? (
              <input type="date" aria-label="Ngày trong kỳ" className={input} value={date}
                onChange={(e) => { if (e.target.value) { setDate(e.target.value); reset(); } }} />
            ) : (
              <div className="flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3 text-[var(--text-secondary)]">
                Khoảng {rangeDays} ngày
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-[var(--bg-surface-elevated)] p-1">
              {(Object.keys(scopes) as ScheduleScope[]).map((key) => (
                <button key={key} type="button" aria-pressed={key === scope}
                  onClick={() => handleScopeChange(key)}
                  className={`rounded-full px-3.5 py-1.5 font-medium ${key === scope ? "bg-[#0b57d0] text-white" : ""}`}>
                  {scopes[key]}
                </button>
              ))}
            </div>
            {scope !== "custom" ? (
              <button
                type="button"
                onClick={() => handleScopeChange("custom")}
                title="Bấm để sửa khoảng thời gian"
                className="rounded-lg px-2 py-1 tabular-nums hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-300"
              >
                {start}{start !== end && " → " + end}
              </button>
            ) : (
              <span className="tabular-nums text-[var(--text-secondary)]">
                {start} → {end}
              </span>
            )}
          </div>

          {scope === "custom" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)]">Từ ngày</span>
                <input
                  type="date"
                  aria-label="Từ ngày"
                  className={input}
                  value={customStart}
                  onChange={(e) => handleCustomStartChange(e.target.value)}
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)]">Đến ngày</span>
                <input
                  type="date"
                  aria-label="Đến ngày"
                  className={input}
                  value={customEnd}
                  onChange={(e) => handleCustomEndChange(e.target.value)}
                />
              </label>
            </div>
          )}

          {mode === "workspace_sync" && !preview && (
            <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xs">Chọn danh sách mục tiêu dài hạn (Workspace)</strong>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Đã chọn {validSourceListIds.length} danh sách
                  {workspaceStats ? ` · ${workspaceStats.included}/${workspaceStats.total} mục tiêu` : ""}
                </span>
              </div>
              {!goalLists.length ? (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Chưa có danh sách mục tiêu dài hạn nào (dạng bảng/danh sách).
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {goalLists.map((l) => {
                    const selected = validSourceListIds.includes(l._id);
                    const wsName = activeWorkspaces.find((w) => w._id === l.workspaceId)?.name;
                    return (
                      <button
                        key={l._id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSourceList(l._id)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                          selected
                            ? "border-[#0b57d0] bg-[#0b57d0] text-white"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-blue-500/40"
                        }`}
                      >
                        {wsName} / {l.name}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] leading-4 text-[var(--text-secondary)]">
                Tự động ưu tiên các mục tiêu chưa hoàn thành hoặc sắp đến hạn ôn tập (tối đa 150 mục) để prompt gọn nhẹ. Không gửi ID của Workspace để tránh AI gán nhầm vào Daily.
              </p>
            </div>
          )}

          {!preview ? (
            <>
              <label className="block space-y-2">
                <strong className="block text-sm">1. Tạo prompt cho ChatGPT, Gemini hoặc AI khác</strong>
                <textarea className={input} rows={2} value={instruction}
                  placeholder={
                    mode === "workspace_sync"
                      ? "Ví dụ: Phân bổ các bài C# Core chưa học vào khung 8:05-9:00 và Tiếng Anh vào buổi tối."
                      : "Ví dụ: Đổi Ôn C# thành Ôn LINQ vào thứ 3, thêm 30 phút đọc sách mỗi tối."
                  }
                  onChange={(e) => { setInstruction(e.target.value); reset(); }} />
              </label>
              <p className="leading-5 text-[var(--text-secondary)]">
                Prompt có tên việc, ngày, giờ và mã công việc trong danh sách đã chọn. Bạn tự dán sang ứng dụng AI. Nháp và ghi chú cá nhân không được đưa vào prompt.
              </p>
              <button type="button"
                disabled={Boolean(rangeError) || (mode === "workspace_sync" && !validSourceListIds.length)}
                className="flex items-center gap-2 rounded-full bg-blue-500/10 px-4 py-2 font-medium text-blue-700 disabled:opacity-45 dark:text-blue-300"
                onClick={() => request("read")}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied
                  ? "Đã sao chép prompt"
                  : mode === "workspace_sync"
                    ? "Sao chép prompt (Workspace + Daily)"
                    : "Sao chép prompt kèm lịch"}
              </button>
              {prompt && (
                <details open={!copied}>
                  <summary className="cursor-pointer">Xem và sao chép thủ công</summary>
                  <textarea className={input + " mt-2"} readOnly rows={5} value={prompt} onFocus={(e) => e.target.select()} />
                </details>
              )}
              <label className="block space-y-2">
                <strong className="block text-sm">2. Dán JSON để xem trước</strong>
                <textarea className={input + " font-mono text-xs"} rows={5} value={raw}
                  placeholder={JSON.stringify({ items: [{ date, title: "Đọc sách", startTime: "20:00", endTime: "20:30" }] })}
                  onChange={(e) => { setRaw(e.target.value); setError(""); }} />
              </label>
            </>
          ) : (
            <div>
              <p className="mb-2 font-semibold">Xem trước · {count} thay đổi · {preview.changes.length - count} bỏ qua</p>
              <ul className="max-h-[40dvh] divide-y divide-[var(--border-hairline)] overflow-auto rounded-xl bg-[var(--bg-surface-elevated)] px-3">
                {preview.changes.map((row, i) => (
                  <li key={i} className="grid grid-cols-[5rem_1fr] gap-2 py-3 leading-5">
                    <span>{row.date}<br /><strong className="text-blue-600 dark:text-blue-300">{actions[row.action]}</strong></span>
                    <div className="min-w-0 break-words">
                      {row.before && row.action === "update" && <div className="line-through opacity-60">{describeItem(row.before)}</div>}
                      <div className="font-medium">{describeItem(row.after)}</div>
                      {row.before?.notes !== row.after.notes && (row.after.notes || row.before?.notes) && (
                        <p>Ghi chú mới · {row.after.notes || "(trống)"}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-2 leading-5">Chỉ cập nhật các ngày trên. Việc mới được thêm một lần cho từng ngày. Không xóa việc khác hoặc đặt lại tiến độ.</p>
            </div>
          )}
          {(rangeError || error) && <p role="alert" className="text-red-500">{rangeError || error}</p>}
          <div className="flex items-center justify-end gap-4 border-t border-[var(--border-hairline)] pt-3">
            {preview && <button type="button" onClick={() => { setPreview(null); setError(""); }}>Sửa JSON</button>}
            <button type="button" disabled={busy || Boolean(rangeError) || (preview ? !count : !raw.trim())}
              onClick={() => request(preview ? "apply" : "preview")}
              className="rounded-full bg-[#0b57d0] px-5 py-2.5 font-medium text-white disabled:opacity-45">
              {busy ? "Đang xử lý…" : preview ? "Áp dụng " + count + " thay đổi" : "Xem trước"}
            </button>
          </div>
        </fieldset>
      )}
    </DailyDialog>
  );
}
