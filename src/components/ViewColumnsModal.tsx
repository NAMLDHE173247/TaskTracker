"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { CustomFieldDTO, ListViewDTO, ViewColumnDTO } from "@/types/tracker";

const BUILTIN_LABELS: Record<string, string> = {
  title: "Nội dung học",
  group: "Giai đoạn / Nhóm",
  mastery: "Mức độ thành thạo",
  status: "Trạng thái",
  checklist: "Checklist",
  nextReviewDate: "Ngày ôn tiếp theo",
  latestResult: "Kết quả gần nhất",
  knowledge: "Kiến thức cần nắm",
  practice: "Bài tập thực hành",
  notes: "Ghi chú",
};

export function ViewColumnsModal({
  listId,
  activeView,
  customFields,
  onClose,
  onSaved,
}: {
  listId: string;
  activeView: ListViewDTO;
  customFields: CustomFieldDTO[];
  onClose: () => void;
  onSaved: (viewId?: string) => void;
}) {
  // Ensure all built-in + custom fields appear in column list
  const allPossibleKeys = [
    ...Object.keys(BUILTIN_LABELS),
    ...customFields.map((cf) => `cf:${cf.key}`),
  ];

  const initialCols: ViewColumnDTO[] = [
    ...activeView.columns,
    ...allPossibleKeys
      .filter((k) => !activeView.columns.some((c) => c.fieldKey === k))
      .map((k, idx) => ({
        fieldKey: k,
        visible: false,
        position: activeView.columns.length + idx,
        width: 160,
      })),
  ].sort((a, b) => a.position - b.position);

  const [columns, setColumns] = useState<ViewColumnDTO[]>(initialCols);
  const [newViewName, setNewViewName] = useState("");
  const [saving, setSaving] = useState(false);

  function getLabel(fieldKey: string) {
    if (fieldKey.startsWith("cf:")) {
      const k = fieldKey.slice(3);
      return customFields.find((cf) => cf.key === k)?.name || k;
    }
    return BUILTIN_LABELS[fieldKey] || fieldKey;
  }

  function move(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= columns.length) return;
    const copy = [...columns];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setColumns(copy.map((c, i) => ({ ...c, position: i })));
  }

  async function saveCurrentView() {
    setSaving(true);
    try {
      const res = await fetch(`/api/list-views/${activeView._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ columns }),
      });
      if (res.ok) {
        onSaved(activeView._id);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  async function saveAsNewView() {
    if (!newViewName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/list-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId,
          name: newViewName.trim(),
          type: "table",
          columns,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onSaved(data.view._id);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-md mac-card rounded-3xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">
              Tùy chỉnh cột — {activeView.name}
            </h2>
            <p className="text-xs text-[#86868b]">
              Ẩn/hiện hoặc sắp xếp lại thứ tự cột của View
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5 mb-5">
          {columns.map((col, idx) => (
            <div
              key={col.fieldKey}
              className="flex items-center justify-between rounded-2xl bg-[#f5f5f7] px-3.5 py-2"
            >
              <label className="flex items-center gap-2.5 text-sm cursor-pointer flex-1">
                <input
                  type="checkbox"
                  checked={col.visible}
                  disabled={col.fieldKey === "title"}
                  onChange={() =>
                    setColumns((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, visible: !c.visible } : c
                      )
                    )
                  }
                  className="h-4 w-4 rounded accent-[#007aff]"
                />
                <span className="font-medium text-[#1d1d1f]">
                  {getLabel(col.fieldKey)}
                </span>
                {col.fieldKey.startsWith("cf:") && (
                  <span className="rounded-full bg-[#007aff]/10 px-2 py-0.5 text-[10px] font-semibold text-[#007aff]">
                    Custom
                  </span>
                )}
              </label>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  className="rounded-lg p-1 text-[#6e6e73] hover:bg-white disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === columns.length - 1}
                  className="rounded-lg p-1 text-[#6e6e73] hover:bg-white disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[#f5f5f7] p-3 mb-4 space-y-2">
          <p className="text-xs font-semibold text-[#6e6e73]">
            Hoặc lưu thành View mới (vd: Ôn tập, Tiến độ)
          </p>
          <div className="flex gap-2">
            <input
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="Tên View mới..."
              className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={!newViewName.trim() || saving}
              onClick={saveAsNewView}
              className="ios-press flex items-center gap-1 rounded-xl bg-black/[0.08] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Lưu View mới
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="ios-press rounded-xl px-4 py-2 text-sm font-medium text-[#6e6e73] hover:bg-black/5"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={saveCurrentView}
            className="ios-press rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
          >
            Lưu vào {activeView.name}
          </button>
        </div>
      </div>
    </div>
  );
}
