"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X, Star } from "lucide-react";
import type { StatusDTO, WorkspaceDTO } from "@/types/tracker";

const STATUS_COLORS = [
  "#64748b",
  "#007aff",
  "#ff9500",
  "#34c759",
  "#af52de",
  "#ff3b30",
];

export function StatusManagerModal({
  workspace,
  onClose,
  onUpdated,
}: {
  workspace: WorkspaceDTO;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#007aff");
  const [category, setCategory] = useState<StatusDTO["category"]>("in_progress");
  const [reassignTarget, setReassignTarget] = useState<Record<string, string>>({});
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch(`/api/statuses?workspaceId=${workspace._id}`);
    const data = await res.json();
    if (res.ok) setStatuses(data.statuses || []);
  }

  useEffect(() => {
    load();
  }, [workspace._id]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: workspace._id,
        name,
        color,
        category,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Không thể thêm trạng thái");
      return;
    }
    setName("");
    await load();
    onUpdated();
  }

  async function handleSetDefault(id: string) {
    setError("");
    const res = await fetch(`/api/statuses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      await load();
      onUpdated();
    }
  }

  async function handleDelete(id: string, reassignId?: string) {
    setError("");
    const qs = reassignId ? `?reassignToStatusId=${reassignId}` : "";
    const res = await fetch(`/api/statuses/${id}${qs}`, { method: "DELETE" });
    const data = await res.json();
    if (res.status === 409) {
      setConflictId(id);
      setError(data.error);
      return;
    }
    if (!res.ok) {
      setError(data.error || "Không thể xóa trạng thái");
      return;
    }
    setConflictId(null);
    await load();
    onUpdated();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg mac-card rounded-3xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">
              Trạng thái của {workspace.name}
            </h2>
            <p className="text-xs text-[#86868b]">
              Tùy chỉnh trạng thái học tập cho riêng Workspace này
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
          {statuses.map((st) => (
            <div
              key={st._id}
              className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#f5f5f7]/70 dark:bg-white/[0.04] px-3.5 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: st.color }}
                  />
                  <span className="text-sm font-medium text-[#1d1d1f]">
                    {st.name}
                  </span>
                  <span className="rounded-full bg-black/[0.06] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] text-[#6e6e73]">
                    {st.category}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSetDefault(st._id)}
                    title="Đặt làm mặc định"
                    className={`rounded-lg px-2 py-1 text-xs flex items-center gap-1 ${
                      st.isDefault
                        ? "bg-[#007aff]/12 text-[#007aff] font-medium"
                        : "text-[#86868b] hover:bg-black/5"
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" />
                    {st.isDefault ? "Mặc định" : "Đặt mặc định"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(st._id)}
                    className="rounded-lg p-1.5 text-[#86868b] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {conflictId === st._id && (
                <div className="mt-2.5 flex items-center gap-2 border-t border-black/[0.06] pt-2.5">
                  <select
                    value={reassignTarget[st._id] || ""}
                    onChange={(e) =>
                      setReassignTarget((p) => ({
                        ...p,
                        [st._id]: e.target.value,
                      }))
                    }
                    className="flex-1 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Chọn trạng thái thay thế...</option>
                    {statuses
                      .filter((o) => o._id !== st._id)
                      .map((o) => (
                        <option key={o._id} value={o._id}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!reassignTarget[st._id]}
                    onClick={() =>
                      handleDelete(st._id, reassignTarget[st._id])
                    }
                    className="rounded-xl bg-[#ff3b30] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                  >
                    Chuyển &amp; Xóa
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-black/[0.07] bg-[#f5f5f7] p-3.5 space-y-3"
        >
          <p className="text-xs font-semibold text-[#1d1d1f]">
            Thêm trạng thái mới
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên trạng thái..."
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none"
              required
            />
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as StatusDTO["category"])
              }
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
            >
              <option value="todo">Chưa làm (todo)</option>
              <option value="in_progress">Đang làm (in_progress)</option>
              <option value="done">Hoàn thành (done)</option>
              <option value="paused">Tạm dừng (paused)</option>
            </select>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {STATUS_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-6 w-6 rounded-full ${
                    color === c ? "ring-2 ring-offset-1 ring-[#007aff]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0066d6]"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
            </button>
          </div>
        </form>

        {error && (
          <p className="mt-3 rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
