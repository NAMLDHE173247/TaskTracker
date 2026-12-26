"use client";

import { HelpTip } from "./HelpTip";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { ListDTO, TaskDTO, WorkspaceDTO } from "@/types/tracker";

const WEEKDAYS = [
  { val: 1, label: "T2" },
  { val: 2, label: "T3" },
  { val: 3, label: "T4" },
  { val: 4, label: "T5" },
  { val: 5, label: "T6" },
  { val: 6, label: "T7" },
  { val: 0, label: "CN" },
];

export function DailyTaskModal({
  workspaces,
  lists,
  defaultDate,
  defaultListId,
  onClose,
  onCreated,
}: {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  defaultDate: string;
  defaultListId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const activeWs = workspaces.filter((w) => !w.isArchived);
  const activeLists = lists.filter((l) => !l.isArchived);
  const initialList =
    activeLists.find((l) => l._id === defaultListId) ||
    activeLists.find((l) => l.defaultView === "daily") ||
    activeLists[0];

  const [workspaceId, setWorkspaceId] = useState(
    initialList?.workspaceId || activeWs[0]?._id || ""
  );
  const [listId, setListId] = useState(initialList?._id || "");
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:00");
  const [notes, setNotes] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "once">(
    "daily"
  );
  const [interval, setInterval] = useState(1);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 3, 5]);
  const [startDate, setStartDate] = useState(defaultDate);
  const [checklistDrafts, setChecklistDrafts] = useState<string[]>([]);
  const [newCheckText, setNewCheckText] = useState("");

  const [mainTasks, setMainTasks] = useState<TaskDTO[]>([]);
  const [relatedTaskId, setRelatedTaskId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/tasks?taskType=main&compact=true")
      .then((r) => r.json())
      .then((d) => setMainTasks(d.tasks || []))
      .catch(() => {});
  }, []);

  const wsLists = activeLists.filter((l) => l.workspaceId === workspaceId);

  function addChecklistItem() {
    if (!newCheckText.trim()) return;
    setChecklistDrafts((p) => [...p, newCheckText.trim()]);
    setNewCheckText("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (startTime && endTime && startTime >= endTime) {
      setError("Giờ kết thúc phải sau giờ bắt đầu.");
      return;
    }
    if (frequency === "weekly" && !daysOfWeek.length) {
      setError("Chọn ít nhất một thứ trong tuần.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          listId,
          taskType: "daily",
          title,
          startTime: startTime || null,
          endTime: endTime || null,
          notes,
          relatedTaskIds: relatedTaskId ? [relatedTaskId] : [],
          checklistItems: checklistDrafts.map((t) => ({ title: t })),
          recurrence: {
            frequency,
            interval,
            daysOfWeek: frequency === "weekly" ? daysOfWeek : [],
            startDate,
            isActive: true,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo Daily Task");
        return;
      }
      onCreated();
      onClose();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1d1d1f]">
            Thêm Daily Task
            <HelpTip label="Lịch lặp">Chọn ngày bắt đầu và tần suất. Nếu chọn lặp theo tuần, hãy chọn cả các thứ cần thực hiện. Mỗi ngày có một checklist và ghi chú riêng.</HelpTip>
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Workspace
              </label>
              <select
                value={workspaceId}
                onChange={(e) => {
                  const nextWs = e.target.value;
                  setWorkspaceId(nextWs);
                  const first = activeLists.find(
                    (l) => l.workspaceId === nextWs
                  );
                  setListId(first?._id || "");
                }}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              >
                {activeWs.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                List
              </label>
              <select
                value={listId}
                onChange={(e) => setListId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
                required
              >
                {wsLists.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Tên công việc hằng ngày
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Ôn C#, Tập thể dục..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              required
              autoFocus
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
              Liên kết với Main Task (tùy chọn)
            </label>
            <select
              value={relatedTaskId}
              onChange={(e) => setRelatedTaskId(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            >
              <option value="">Không liên kết</option>
              {mainTasks.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          {/* Recurrence */}
          <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[#1d1d1f]">
              Quy tắc lặp lại
            </p>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.05] p-1">
              {(["daily", "weekly", "once"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFrequency(f)}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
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

            {frequency === "weekly" && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((wd) => {
                  const active = daysOfWeek.includes(wd.val);
                  return (
                    <button
                      key={wd.val}
                      type="button"
                      onClick={() =>
                        setDaysOfWeek((prev) =>
                          active
                            ? prev.filter((d) => d !== wd.val)
                            : [...prev, wd.val]
                        )
                      }
                      className={`h-8 w-9 rounded-xl text-xs font-medium transition ${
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

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#6e6e73] mb-1">
                  Bắt đầu từ ngày
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  required
                />
              </div>
              {frequency !== "once" && (
                <div>
                  <label className="block text-[11px] text-[#6e6e73] mb-1">
                    Chu kỳ (mỗi N {frequency === "daily" ? "ngày" : "tuần"})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={interval}
                    onChange={(e) => setInterval(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Template sub-checklist */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#6e6e73]">
              Checklist con mỗi ngày (tùy chọn)
            </label>
            {checklistDrafts.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl bg-[#f5f5f7] px-3 py-1.5 text-xs"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() =>
                    setChecklistDrafts((p) => p.filter((_, idx) => idx !== i))
                  }
                  className="text-[#86868b] hover:text-[#ff3b30]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                value={newCheckText}
                onChange={(e) => setNewCheckText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addChecklistItem();
                  }
                }}
                placeholder="Thêm bước con (vd: Nghe 15 phút)..."
                className="flex-1 rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-1.5 text-xs focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={addChecklistItem}
                className="rounded-xl bg-black/[0.06] px-3 py-1.5 text-xs font-medium hover:bg-black/10"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Ghi chú mẫu
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú chung..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ios-press rounded-xl px-4 py-2 text-sm font-medium text-[#6e6e73] hover:bg-black/5"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="ios-press rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
            >
              {saving ? "Đang tạo..." : "Tạo Daily Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
