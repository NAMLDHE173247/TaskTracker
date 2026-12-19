"use client";

import { useState } from "react";
import { X } from "lucide-react";

export function ListModal({
  workspaceId,
  workspaceName,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  workspaceName: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [defaultView, setDefaultView] = useState<"table" | "daily">("table");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, name, description, defaultView }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo List");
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
      <div className="w-full max-w-md mac-card rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">
              Thêm List mới
            </h2>
            <p className="text-xs text-[#86868b]">Trong {workspaceName}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Tên danh sách / Bảng
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Ngữ pháp, Unity 2D, Sách kỹ thuật..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:bg-white focus:outline-none"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Mô tả
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tùy chọn..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1.5">
              Kiểu hiển thị mặc định
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/[0.05] p-1">
              <button
                type="button"
                onClick={() => setDefaultView("table")}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  defaultView === "table"
                    ? "bg-white text-[#1d1d1f] shadow-sm"
                    : "text-[#6e6e73]"
                }`}
              >
                Bảng học tập (Main)
              </button>
              <button
                type="button"
                onClick={() => setDefaultView("daily")}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  defaultView === "daily"
                    ? "bg-white text-[#1d1d1f] shadow-sm"
                    : "text-[#6e6e73]"
                }`}
              >
                Thói quen (Daily)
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
              {saving ? "Đang tạo..." : "Tạo List"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
