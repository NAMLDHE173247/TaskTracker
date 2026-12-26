"use client";

import { useEffect, useState } from "react";
import { Archive, Save, X } from "lucide-react";
import type { TaskDTO } from "@/types/tracker";

const WEEKDAYS = [
  { val: 1, label: "T2" },
  { val: 2, label: "T3" },
  { val: 3, label: "T4" },
  { val: 4, label: "T5" },
  { val: 5, label: "T6" },
  { val: 6, label: "T7" },
  { val: 0, label: "CN" },
];

export function DailyTaskDrawer({
  taskId,
  onClose,
  onUpdated,
}: {
  taskId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [task, setTask] = useState<TaskDTO | null>(null);
  const [mainTasks, setMainTasks] = useState<TaskDTO[]>([]);
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [notes, setNotes] = useState("");
  const [relatedTaskId, setRelatedTaskId] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "once">(
    "daily"
  );
  const [interval, setInterval] = useState("1");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load(url: string) {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error("Load failed");
      return res.json();
    }
    Promise.all([
      load(`/api/tasks/${taskId}`),
      load("/api/tasks?taskType=main&compact=true"),
    ]).then(([tData, mData]) => {
      const t = tData.task as TaskDTO;
      if (signal.aborted) return;
      if (t) {
        setTask(t);
        setTitle(t.title);
        setStartTime(t.startTime || "");
        setEndTime(t.endTime || "");
        setNotes(t.notes || "");
        setRelatedTaskId(t.relatedTaskIds?.[0] || "");
        if (t.recurrence) {
          setFrequency(t.recurrence.frequency);
          setInterval(String(t.recurrence.interval));
          setStartDate(t.recurrence.startDate);
          setEndDate(t.recurrence.endDate || "");
          setDaysOfWeek(t.recurrence.daysOfWeek || []);
          setIsActive(t.recurrence.isActive);
        }
      }
      setMainTasks(mData.tasks || []);
    }).catch(() => {
      if (!signal.aborted) setError("Không tải được thông tin công việc.");
    });
    return () => controller.abort();
  }, [taskId]);

  async function handleSave() {
    setError("");
    if (!title.trim()) return setError("Vui lòng nhập tên công việc.");
    if (startTime && endTime && startTime >= endTime) {
      return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    }
    if (!startDate || (frequency !== "once" && endDate && endDate < startDate)) {
      return setError("Kiểm tra ngày bắt đầu và ngày kết thúc.");
    }
    if (frequency === "weekly" && !daysOfWeek.length && isActive) {
      return setError("Chọn ít nhất một thứ trong tuần.");
    }
    if (frequency !== "once" && (!Number.isInteger(+interval) || +interval < 1 || +interval > 365)) {
      return setError("Chu kỳ phải là số nguyên từ 1 đến 365.");
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          startTime: startTime || null,
          endTime: endTime || null,
          notes,
          relatedTaskIds: relatedTaskId ? [relatedTaskId] : [],
          recurrence: {
            frequency,
            interval: frequency === "once" ? 1 : Number(interval),
            startDate,
            endDate: frequency === "once" ? null : endDate || null,
            daysOfWeek: frequency === "weekly" ? daysOfWeek : [],
            isActive,
          },
        }),
      });
      if (res.ok) {
        onUpdated();
        onClose();
      } else {
        setError("Không lưu được thay đổi. Hãy kiểm tra thông tin và thử lại.");
      }
    } catch {
      setError("Không kết nối được máy chủ. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    onUpdated();
    onClose();
  }

  if (!task) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
        <div className="h-full w-full max-w-md mac-glass p-6">
          {error || "Đang tải…"}
          <button type="button" className="ml-3 underline" onClick={onClose}>Đóng</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div role="dialog" aria-label="Chỉnh sửa lịch lặp" className="flex h-dvh w-full max-w-md flex-col bg-white shadow-2xl border-l border-black/[0.07]">
        <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-5 py-4 mac-glass">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
              Chỉnh sửa lịch lặp
            </p>
            <h2 className="break-words text-sm font-semibold text-[#1d1d1f]">
              {task.title}
            </h2>
          </div>
          <button
            aria-label="Đóng"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
          <div className="rounded-2xl bg-[#007aff]/8 px-3.5 py-2.5 text-xs text-[#005bb5] dark:text-blue-300">
            Thay đổi áp dụng cho những lần tiếp theo. Các ngày đã ghi nhận, kể cả hôm nay, vẫn giữ tên và giờ cũ.
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Tên Daily Task
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Giờ bắt đầu
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Giờ kết thúc
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Ghi chú mặc định
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Liên kết với Main Task
            </label>
            <select
              value={relatedTaskId}
              onChange={(e) => setRelatedTaskId(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            >
              <option value="">Không liên kết</option>
              {mainTasks.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1d1d1f]">
                Quy tắc lặp lại
              </span>
              <label className="flex items-center gap-1.5 text-xs text-[#48484a]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                {isActive ? "Đang bật" : "Đã tắt"}
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.05] p-1">
              {(["daily", "weekly", "once"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={frequency === f}
                  onClick={() => setFrequency(f)}
                  className={`rounded-lg py-1.5 text-xs font-medium ${
                    frequency === f
                      ? "bg-white text-[#1d1d1f] shadow-sm"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {f === "daily"
                    ? "Hằng ngày"
                    : f === "weekly"
                      ? "Theo tuần"
                      : "Một lần"}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs font-medium">
              <label className="min-w-0">
                {frequency === "once" ? "Ngày thực hiện" : "Ngày bắt đầu"}
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 block w-full min-w-0 rounded-xl border border-black/10 bg-white px-2 py-2"
                />
              </label>
              {frequency !== "once" && (
                <label className="min-w-0">
                  Ngày kết thúc
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 block w-full min-w-0 rounded-xl border border-black/10 bg-white px-2 py-2"
                  />
                </label>
              )}
            </div>
            {frequency !== "once" && (
              <>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Để trống ngày kết thúc nếu muốn lặp vô thời hạn.
                </p>
                <label className="flex items-center gap-2 text-xs font-medium">
                  Lặp mỗi
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={interval}
                    onChange={(e) => setInterval(e.target.value)}
                    className="w-20 rounded-xl border border-black/10 bg-white px-2.5 py-1.5"
                  />
                  {frequency === "weekly" ? "tuần" : "ngày"}
                </label>
              </>
            )}
            {frequency === "weekly" && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((wd) => {
                  const active = daysOfWeek.includes(wd.val);
                  return (
                    <button
                      key={wd.val}
                      aria-pressed={active}
                      type="button"
                      onClick={() =>
                        setDaysOfWeek((prev) =>
                          active
                            ? prev.filter((d) => d !== wd.val)
                            : [...prev, wd.val]
                        )
                      }
                      className={`h-8 w-9 rounded-xl text-xs font-medium ${
                        active
                          ? "bg-[#007aff] text-white"
                          : "bg-white text-[#6e6e73] border border-black/10"
                      }`}
                    >
                      {wd.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {error && <p role="alert" className="px-5 py-2 text-xs text-red-500">{error}</p>}
        <div className="flex shrink-0 items-center justify-between border-t border-black/[0.06] px-5 py-3.5">
          <button
            type="button"
            onClick={handleArchive}
            className="ios-press flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#ff3b30] hover:bg-[#ff3b30]/10"
          >
            <Archive className="h-3.5 w-3.5" />
            Lưu trữ
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </div>
    </div>
  );
}
