"use client";

import { useState } from "react";
import { CalendarDays, Repeat2 } from "lucide-react";
import { type CalendarColorId } from "@/lib/domain/calendar-colors";
import type { ScheduleFields } from "@/lib/domain/schedule";
import { CalendarColorSwatches } from "./CalendarColorSwatches";
import { DailyDialog } from "./DailyDialog";

export type DayEdit = ScheduleFields & { date: string; taskId: string; listId: string };

export function EditDailyItem({
  item,
  color = null,
  onChangeColor,
  onTemplate,
  onClose,
  onSaved,
}: {
  item: DayEdit;
  color?: CalendarColorId | null;
  onChangeColor?: (color: CalendarColorId | null) => void;
  onTemplate: () => void;
  onClose: () => void;
  onSaved: (fields: ScheduleFields) => void;
}) {
  const { date, taskId, listId } = item;
  const [title, setTitle] = useState(item.title);
  const [start, setStart] = useState(item.startTime ?? "");
  const [end, setEnd] = useState(item.endTime ?? "");
  const [notes, setNotes] = useState(item.notes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (end && (!start || end <= start)) {
      setError("Giờ kết thúc phải sau giờ bắt đầu.");
      return;
    }
    const fields = { title: title.trim(), startTime: start || null, endTime: end || null, notes };
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/daily/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit", scope: "day", date, listId, item: { date, taskId, ...fields },
        }),
      });
      const result = await res.json();
      if (!res.ok) setError(result.error || "Không lưu được lịch.");
      else onSaved(fields);
    } catch {
      setError("Không thể lưu. Hãy kiểm tra kết nối và thử lại.");
    } finally {
      setSaving(false);
    }
  }

  const input = "mt-1.5 block w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-3 py-2.5 text-sm font-normal focus:outline-blue-500";
  return (
    <DailyDialog title={"Sửa lịch ngày " + date.split("-").reverse().join("/")}
      icon={<CalendarDays className="size-5" />} onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={save} className="space-y-4 text-xs font-medium">
        <p className="rounded-xl bg-blue-500/10 px-3 py-2.5 leading-5 text-blue-800 dark:text-blue-200">
          Chỉ thay đổi ngày này. Các ngày khác, checklist và tiến độ đã ghi nhận được giữ nguyên.
        </p>
        <label className="block">Tên công việc
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={250} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>Giờ bắt đầu
            <input type="time" className={input} value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>Giờ kết thúc
            <input type="time" className={input} value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <label className="block">Ghi chú công việc
          <textarea className={input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={8000} />
        </label>
        {onChangeColor && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Màu nền (áp dụng cho cả Lịch & Danh sách)</span>
              {color && (
                <button
                  type="button"
                  onClick={() => onChangeColor(null)}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-300 hover:underline"
                >
                  Tự động
                </button>
              )}
            </div>
            <CalendarColorSwatches
              selected={color}
              includeNone
              columnsClass="grid-cols-9 gap-1.5"
              swatchHeightClass="h-8"
              onSelect={(id) => onChangeColor(color === id ? null : id)}
            />
          </div>
        )}
        {error && <p role="alert" className="text-red-500">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" disabled={saving} className="flex items-center gap-1.5 py-2 text-blue-600 dark:text-blue-300"
            onClick={() => {
              const dirty = title !== item.title || notes !== item.notes || start !== (item.startTime || "") || end !== (item.endTime || "");
              if (!dirty || window.confirm("Bỏ thay đổi chưa lưu và mở mẫu lặp?")) onTemplate();
            }}>
            <Repeat2 className="size-4" /> Sửa mẫu lặp
          </button>
          <button type="submit" disabled={saving || !title.trim()} className="rounded-full bg-[#0b57d0] px-4 py-2.5 text-white disabled:opacity-50">
            {saving ? "Đang lưu…" : "Lưu riêng ngày này"}
          </button>
        </div>
      </form>
    </DailyDialog>
  );
}
