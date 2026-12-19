"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { CustomFieldDTO } from "@/types/tracker";

export function CustomFieldModal({
  listId,
  existingFields,
  onClose,
  onUpdated,
}: {
  listId: string;
  existingFields: CustomFieldDTO[];
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<CustomFieldDTO["type"]>("text");
  const [optionsText, setOptionsText] = useState("");
  const [isRequired, setIsRequired] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const options =
        type === "select" || type === "multi_select"
          ? optionsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .map((label) => ({ label, color: "#007aff" }))
          : [];

      const res = await fetch("/api/custom-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, name, type, options, isRequired }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo cột");
        return;
      }
      setName("");
      setOptionsText("");
      onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: string) {
    await fetch(`/api/custom-fields/${id}`, { method: "DELETE" });
    onUpdated();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg mac-card rounded-3xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">
              Quản lý Custom Fields
            </h2>
            <p className="text-xs text-[#86868b]">
              Thêm cột tùy biến cho riêng List này mà không cần sửa cấu trúc DB
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 mb-5">
          {existingFields.map((cf) => (
            <div
              key={cf._id}
              className="flex items-center justify-between rounded-2xl bg-[#f5f5f7] px-3.5 py-2.5 text-sm"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#1d1d1f]">{cf.name}</span>
                <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] text-[#6e6e73]">
                  {cf.type}
                </span>
              </div>
              <button
                onClick={() => handleArchive(cf._id)}
                className="rounded-lg p-1 text-[#86868b] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {existingFields.length === 0 && (
            <p className="text-xs text-[#86868b]">
              Chưa có cột tùy chỉnh nào.
            </p>
          )}
        </div>

        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-[#f5f5f7] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#1d1d1f]">Thêm cột mới</p>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên cột (vd: Số trang, Link GitHub)..."
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-xs"
              required
            />
            <select
              value={type}
              onChange={(e) =>
                setType(e.target.value as CustomFieldDTO["type"])
              }
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-xs"
            >
              <option value="text">Văn bản (text)</option>
              <option value="number">Số (number)</option>
              <option value="date">Ngày (date)</option>
              <option value="checkbox">Checkbox</option>
              <option value="select">Chọn 1 (select)</option>
              <option value="multi_select">Chọn nhiều (multi_select)</option>
              <option value="url">Đường dẫn (url)</option>
            </select>
          </div>

          {(type === "select" || type === "multi_select") && (
            <input
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder="Các lựa chọn, ngăn cách bằng dấu phẩy (vd: Dễ, Trung bình, Khó)"
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs"
            />
          )}

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-[#48484a]">
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => setIsRequired(e.target.checked)}
              />
              Bắt buộc nhập
            </label>
            <button
              type="submit"
              disabled={saving}
              className="ios-press flex items-center gap-1 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm cột
            </button>
          </div>

          {error && <p className="text-xs text-[#ff3b30]">{error}</p>}
        </form>
      </div>
    </div>
  );
}
