"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { WorkspaceDTO } from "@/types/tracker";

export function SessionModal({
  workspaces,
  onClose,
  onCreated,
}: {
  workspaces: WorkspaceDTO[];
  onClose: () => void;
  onCreated: (sessionId: string) => void;
}) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [workspaceId, setWorkspaceId] = useState(
    workspaces.find((w) => !w.isArchived)?._id || ""
  );
  const [title, setTitle] = useState("");
  const [sessionDate, setSessionDate] = useState(today);
  const [durationMinutes, setDurationMinutes] = useState<string>("45");
  const [summary, setSummary] = useState("");
  const [strengths, setStrengths] = useState("");
  const [weaknesses, setWeaknesses] = useState("");
  const [effortScore, setEffortScore] = useState<string>("8");
  const [resultScore, setResultScore] = useState<string>("8");
  const [forgettingRisk, setForgettingRisk] = useState<
    "low" | "medium" | "high"
  >("medium");
  const [homework, setHomework] = useState("");
  const [nextSessionPlan, setNextSessionPlan] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/learning-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: workspaceId || null,
          title,
          sessionDate,
          durationMinutes: durationMinutes ? Number(durationMinutes) : null,
          summary,
          strengths,
          weaknesses,
          effortScore: effortScore ? Number(effortScore) : null,
          resultScore: resultScore ? Number(resultScore) : null,
          forgettingRisk,
          homework,
          nextSessionPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo buổi học");
        return;
      }
      onCreated(data.session._id);
      onClose();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1d1d1f]">
            Tạo buổi học mới (Learning Session)
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Tên buổi học
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Buổi học C# sáng — OOP & Method"
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Ngày học
              </label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Workspace
              </label>
              <select
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              >
                <option value="">Chung</option>
                {workspaces
                  .filter((w) => !w.isArchived)
                  .map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Thời lượng (phút)
              </label>
              <input
                type="number"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Nỗ lực / Kết quả
              </label>
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={effortScore}
                  onChange={(e) => setEffortScore(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={resultScore}
                  onChange={(e) => setResultScore(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                Nguy cơ quên
              </label>
              <select
                value={forgettingRisk}
                onChange={(e) =>
                  setForgettingRisk(e.target.value as typeof forgettingRisk)
                }
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
              >
                <option value="low">Thấp (low)</option>
                <option value="medium">Trung bình (medium)</option>
                <option value="high">Cao (high)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Tóm tắt buổi học
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Tổng quan nội dung đã học trong buổi..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Điểm mạnh
              </label>
              <input
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Điểm yếu
              </label>
              <input
                value={weaknesses}
                onChange={(e) => setWeaknesses(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Bài về nhà
              </label>
              <input
                value={homework}
                onChange={(e) => setHomework(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Kế hoạch buổi tiếp theo
              </label>
              <input
                value={nextSessionPlan}
                onChange={(e) => setNextSessionPlan(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
              />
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
              {saving ? "Đang tạo..." : "Tạo buổi học"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
