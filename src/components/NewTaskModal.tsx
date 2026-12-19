"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { GroupDTO, MasteryLevelDTO, StatusDTO } from "@/types/tracker";

export function NewTaskModal({
  workspaceId,
  listId,
  groups,
  statuses,
  masteryLevels,
  defaultGroupId,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  listId: string;
  groups: GroupDTO[];
  statuses: StatusDTO[];
  masteryLevels: MasteryLevelDTO[];
  defaultGroupId?: string | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const defaultStatus =
    statuses.find((s) => s.isDefault) || statuses[0];

  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState(defaultGroupId || "");
  const [statusId, setStatusId] = useState(defaultStatus?._id || "");
  const [masteryLevel, setMasteryLevel] = useState(0);
  const [knowledge, setKnowledge] = useState("");
  const [practice, setPractice] = useState("");
  const [notes, setNotes] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [checklist, setChecklist] = useState<string[]>([]);
  const [newCheck, setNewCheck] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function addChecklistItem() {
    if (!newCheck.trim()) return;
    setChecklist((p) => [...p, newCheck.trim()]);
    setNewCheck("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          listId,
          groupId: groupId || null,
          statusId: statusId || null,
          masteryLevel,
          taskType: "main",
          title,
          knowledge,
          practice,
          notes,
          nextReviewDate: nextReviewDate || null,
          checklistItems: checklist.map((c) => ({ title: c })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo Task");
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
            Thêm nội dung / Task mới
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Nội dung học / Tên Task
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Hàm & Phương thức, Câu điều kiện..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Nhóm / Giai đoạn
              </label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              >
                <option value="">Chưa phân nhóm</option>
                {groups.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Trạng thái
              </label>
              <select
                value={statusId}
                onChange={(e) => setStatusId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              >
                {statuses.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Mức thành thạo
              </label>
              <select
                value={masteryLevel}
                onChange={(e) => setMasteryLevel(Number(e.target.value))}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              >
                {(masteryLevels.length > 0
                  ? masteryLevels
                  : [0, 1, 2].map((l) => ({ level: l, name: `Mức ${l}` }))
                )
                  .filter((m) => m.level <= 2)
                  .map((m) => (
                    <option key={m.level} value={m.level}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Kiến thức cần nắm
              </label>
              <textarea
                rows={2}
                value={knowledge}
                onChange={(e) => setKnowledge(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Bài tập thực hành
              </label>
              <textarea
                rows={2}
                value={practice}
                onChange={(e) => setPractice(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Ghi chú chung
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Ngày ôn dự kiến
              </label>
              <input
                type="date"
                value={nextReviewDate}
                onChange={(e) => setNextReviewDate(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#6e6e73]">
              Checklist đầu mục ({checklist.length})
            </label>
            {checklist.map((c, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-xl bg-[#f5f5f7] px-3 py-1.5 text-xs"
              >
                <span>{c}</span>
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((p) => p.filter((_, i) => i !== idx))
                  }
                  className="text-[#86868b] hover:text-[#ff3b30]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                value={newCheck}
                onChange={(e) => setNewCheck(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addChecklistItem();
                  }
                }}
                placeholder="Thêm mục checklist..."
                className="flex-1 rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={addChecklistItem}
                className="rounded-xl bg-black/[0.06] px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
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
              {saving ? "Đang tạo..." : "Tạo Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
