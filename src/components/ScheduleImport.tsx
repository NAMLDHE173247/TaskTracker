"use client";

import { useState } from "react";
import { Check, Copy, Import } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  schedulePeriod, schedulePrompt,
  type ScheduleChange, type ScheduleFields, type ScheduleScope,
} from "@/lib/domain/schedule";
import type { ListDTO, WorkspaceDTO } from "@/types/tracker";
import { DailyDialog } from "./DailyDialog";

const scopes = { day: "Ngày", week: "Tuần", month: "Tháng" };
const actions = { create: "Thêm", update: "Sửa", skip: "Bỏ qua" };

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
  const available = lists.filter((l) => !l.isArchived && (!scopedListId || l._id === scopedListId)
    && workspaces.some((w) => w._id === l.workspaceId && !w.isArchived));
  const [listId, setListId] = useState(scopedListId || available.find((l) => l.defaultView === "daily")?._id || available[0]?._id || "");
  const [scope, setScope] = useState(initialScope);
  const [date, setDate] = useState(initialDate);
  const [instruction, setInstruction] = useState("");
  const [prompt, setPrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<{ changes: ScheduleChange[]; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { start, end } = schedulePeriod(date, scope);
  const count = preview?.changes.filter((c) => c.action !== "skip").length ?? 0;

  function reset() {
    setPrompt("");
    setCopied(false);
    setPreview(null);
    setError("");
  }

  async function request(action: "read" | "preview" | "apply") {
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
        body: JSON.stringify({ action, date, listId, scope, items, token: preview?.token }),
      });
      const result = await res.json();
      if (!res.ok) {
        if (res.status === 409) setPreview(null);
        throw new Error(result.error || "Không xử lý được lịch.");
      }
      if (action === "read") {
        const text = schedulePrompt(start, end, result.rows, instruction);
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
          <div className="grid gap-2 sm:grid-cols-2">
            <select aria-label="Danh sách đích" className={input} value={listId}
              onChange={(e) => { setListId(e.target.value); reset(); }}>
              {available.map((l) => (
                <option key={l._id} value={l._id}>{workspaces.find((w) => w._id === l.workspaceId)?.name} / {l.name}</option>
              ))}
            </select>
            <input type="date" aria-label="Ngày trong kỳ" className={input} value={date}
              onChange={(e) => { if (e.target.value) { setDate(e.target.value); reset(); } }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-[var(--bg-surface-elevated)] p-1">
              {(Object.keys(scopes) as ScheduleScope[]).map((key) => (
                <button key={key} type="button" aria-pressed={key === scope}
                  onClick={() => { setScope(key); reset(); }}
                  className={`rounded-full px-4 py-1.5 font-medium ${key === scope ? "bg-[#0b57d0] text-white" : ""}`}>
                  {scopes[key]}
                </button>
              ))}
            </div>
            <span className="tabular-nums">{start}{start !== end && " → " + end}</span>
          </div>
          {!preview ? (
            <>
              <label className="block space-y-2">
                <strong className="block text-sm">1. Tạo prompt cho ChatGPT, Gemini hoặc AI khác</strong>
                <textarea className={input} rows={2} value={instruction}
                  placeholder="Ví dụ: Đổi Ôn C# thành Ôn LINQ vào thứ 3, thêm 30 phút đọc sách mỗi tối."
                  onChange={(e) => { setInstruction(e.target.value); reset(); }} />
              </label>
              <p className="leading-5 text-[var(--text-secondary)]">
                Prompt có tên việc, ngày, giờ và mã công việc trong danh sách đã chọn. Bạn tự dán sang ứng dụng AI. Nháp và ghi chú cá nhân không được đưa vào prompt.
              </p>
              <button type="button" className="flex items-center gap-2 rounded-full bg-blue-500/10 px-4 py-2 font-medium text-blue-700 dark:text-blue-300"
                onClick={() => request("read")}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Đã sao chép prompt" : "Sao chép prompt kèm lịch"}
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
          {error && <p role="alert" className="text-red-500">{error}</p>}
          <div className="flex items-center justify-end gap-4 border-t border-[var(--border-hairline)] pt-3">
            {preview && <button type="button" onClick={() => { setPreview(null); setError(""); }}>Sửa JSON</button>}
            <button type="button" disabled={busy || (preview ? !count : !raw.trim())}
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
