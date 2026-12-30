"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type {
  CustomFieldDTO,
  GroupDTO,
  LearningRecordDTO,
  MasteryLevelDTO,
  StatusDTO,
  TaskDTO,
} from "@/types/tracker";
import { TaskLearningTimeline } from "./TaskLearningTimeline";

export function TaskDetailDrawer({
  taskId,
  groups,
  statuses,
  masteryLevels,
  customFields,
  onClose,
  onUpdated,
}: {
  taskId: string;
  groups: GroupDTO[];
  statuses: StatusDTO[];
  masteryLevels: MasteryLevelDTO[];
  customFields: CustomFieldDTO[];
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [tab, setTab] = useState<"details" | "history" | "custom">("details");
  const [task, setTask] = useState<TaskDTO | null>(null);
  const [historyRecords, setHistoryRecords] = useState<LearningRecordDTO[]>([]);
  const [eligibility, setEligibility] = useState<{
    eligible: boolean;
    independentSessionCount: number;
    distinctDates: string[];
  } | null>(null);

  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [masteryLevel, setMasteryLevel] = useState(0);
  const [knowledge, setKnowledge] = useState("");
  const [practice, setPractice] = useState("");
  const [notes, setNotes] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, unknown>>({});

  const [newCheckTitle, setNewCheckTitle] = useState("");
  const [masteryWarning, setMasteryWarning] = useState<string | null>(null);
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [masteryOverrideReason, setMasteryOverrideReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    const [tRes, hRes] = await Promise.all([
      fetch(`/api/tasks/${taskId}`),
      fetch(`/api/tasks/${taskId}/learning-history`),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      const t = td.task as TaskDTO;
      setTask(t);
      setTitle(t.title);
      setGroupId(t.groupId || "");
      setStatusId(t.statusId || "");
      setMasteryLevel(t.masteryLevel);
      setKnowledge(t.knowledge || "");
      setPractice(t.practice || "");
      setNotes(t.notes || "");
      setNextReviewDate(t.nextReviewDate || "");
      setCustomValues(t.customValues || {});
    }
    if (hRes.ok) {
      const hd = await hRes.json();
      setHistoryRecords(hd.records || []);
      setEligibility(hd.masteryEligibility || null);
    }
  }, [taskId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSave() {
    if (!task) return;
    setError("");
    setMasteryWarning(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${task._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          groupId: groupId || null,
          statusId: statusId || null,
          masteryLevel,
          confirmOverride,
          masteryOverrideReason: confirmOverride
            ? masteryOverrideReason
            : undefined,
          knowledge,
          practice,
          notes,
          nextReviewDate: nextReviewDate || null,
          customValues,
        }),
      });
      const data = await res.json();
      if (res.status === 422) {
        setMasteryWarning(data.error);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Không thể cập nhật Task");
        return;
      }
      setConfirmOverride(false);
      setMasteryOverrideReason("");
      await loadAll();
      onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function mutateChecklist(payload: Record<string, unknown>) {
    if (!task) return;
    const res = await fetch(`/api/tasks/${task._id}/checklist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        expectedUpdatedAt: task.updatedAt,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setTask(data.task);
      onUpdated();
    } else if (res.status === 409) {
      await loadAll();
    }
  }

  async function handleToggleArchive() {
    if (!task) return;
    if (task.isArchived) {
      await fetch(`/api/tasks/${task._id}/restore`, { method: "POST" });
    } else {
      await fetch(`/api/tasks/${task._id}`, { method: "DELETE" });
    }
    await loadAll();
    onUpdated();
  }

  if (!task) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
        <div className="h-full w-full max-w-2xl bg-white p-6">
          Đang tải chi tiết...
        </div>
      </div>
    );
  }

  const progress = task.checklistProgress || {
    completed: 0,
    total: 0,
    percent: 0,
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-l border-black/[0.07]">
        {/* Header */}
        <div className="border-b border-black/[0.06] px-6 py-4 mac-glass space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                <span>Chi tiết nội dung học</span>
                {task.isArchived && (
                  <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[#b25e00]">
                    Đã lưu trữ
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-[#1d1d1f] truncate mt-0.5">
                {task.title}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Apple Segmented Control */}
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-black/[0.05] p-1">
            <button
              type="button"
              onClick={() => setTab("details")}
              className={`rounded-xl py-1.5 text-xs font-medium transition ${
                tab === "details"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Chi tiết &amp; Checklist ({progress.completed}/{progress.total})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`rounded-xl py-1.5 text-xs font-medium transition ${
                tab === "history"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Lịch sử học tập ({historyRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("custom")}
              className={`rounded-xl py-1.5 text-xs font-medium transition ${
                tab === "custom"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Thuộc tính riêng ({customFields.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "details" && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Tên chủ đề / Task
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm font-medium focus:bg-white focus:border-[#007aff] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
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
                    onChange={(e) => {
                      setMasteryLevel(Number(e.target.value));
                      setMasteryWarning(null);
                    }}
                    className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
                  >
                    {(masteryLevels.length > 0
                      ? masteryLevels
                      : [0, 1, 2, 3, 4].map((l) => ({
                          level: l,
                          name: `Mức ${l}`,
                        }))
                    ).map((m) => (
                      <option key={m.level} value={m.level}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
                    Ngày ôn tiếp theo
                  </label>
                  <input
                    type="date"
                    value={nextReviewDate}
                    onChange={(e) => setNextReviewDate(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {masteryWarning && (
                <div className="rounded-2xl border border-[#ff9500]/40 bg-[#ff9500]/10 p-3.5 space-y-2">
                  <div className="flex items-start gap-2 text-xs font-medium text-[#b25e00]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{masteryWarning}</span>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#1d1d1f]">
                    <input
                      type="checkbox"
                      checked={confirmOverride}
                      onChange={(e) => setConfirmOverride(e.target.checked)}
                    />
                    Xác nhận ghi đè nâng mức (nhập lý do bên dưới)
                  </label>
                  {confirmOverride && (
                    <input
                      value={masteryOverrideReason}
                      onChange={(e) => setMasteryOverrideReason(e.target.value)}
                      placeholder="Lý do ghi đè..."
                      className="w-full rounded-xl border border-[#ff9500]/40 bg-white px-3 py-1.5 text-xs"
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    Kiến thức cần nắm
                  </label>
                  <textarea
                    rows={3}
                    value={knowledge}
                    onChange={(e) => setKnowledge(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    Bài tập thực hành
                  </label>
                  <textarea
                    rows={3}
                    value={practice}
                    onChange={(e) => setPractice(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Ghi chú chung (ít thay đổi — nhật ký buổi học lưu riêng ở tab Lịch sử học tập)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:outline-none"
                />
              </div>

              {/* Checklist Section */}
              <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#f5f5f7]/60 dark:bg-white/[0.04] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1d1d1f]">
                    Checklist kiến thức ({progress.completed}/{progress.total})
                  </span>
                  <span className="text-[11px] text-[#86868b]">
                    {progress.percent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07]">
                  <div
                    className="h-full rounded-full bg-[#007aff] transition-all duration-300"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>

                <div className="space-y-1.5">
                  {task.checklistItems.map((item) => (
                    <div
                      key={item._id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-black/[0.05]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          mutateChecklist({
                            action: "toggle",
                            itemId: item._id,
                            isCompleted: !item.isCompleted,
                          })
                        }
                        className="flex items-center gap-2.5 flex-1 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition ${
                            item.isCompleted
                              ? "border-[#007aff] bg-[#007aff] text-white"
                              : "border-black/25 bg-white"
                          }`}
                        >
                          {item.isCompleted && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span
                          className={`text-xs ${
                            item.isCompleted
                              ? "line-through text-[#86868b]"
                              : "text-[#1d1d1f]"
                          }`}
                        >
                          {item.title}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          mutateChecklist({
                            action: "delete",
                            itemId: item._id,
                          })
                        }
                        className="text-[#86868b] hover:text-[#ff3b30]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    value={newCheckTitle}
                    onChange={(e) => setNewCheckTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newCheckTitle.trim()) {
                        e.preventDefault();
                        mutateChecklist({
                          action: "add",
                          title: newCheckTitle.trim(),
                        });
                        setNewCheckTitle("");
                      }
                    }}
                    placeholder="Thêm mục checklist mới..."
                    className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs focus:border-[#007aff] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCheckTitle.trim()) return;
                      mutateChecklist({
                        action: "add",
                        title: newCheckTitle.trim(),
                      });
                      setNewCheckTitle("");
                    }}
                    className="ios-press rounded-xl bg-black/[0.06] px-3 py-1.5 text-xs font-medium hover:bg-black/10"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "history" && (
            <TaskLearningTimeline
              taskId={task._id}
              taskTitle={task.title}
              workspaceId={task.workspaceId}
              currentMastery={task.masteryLevel}
              masteryLevels={masteryLevels}
              records={historyRecords}
              eligibility={eligibility}
              onReload={() => {
                loadAll();
                onUpdated();
              }}
            />
          )}

          {tab === "custom" && (
            <div className="space-y-4">
              {customFields.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/15 bg-[#f5f5f7] p-6 text-center text-xs text-[#86868b]">
                  List này chưa có Custom Field nào. Hãy tạo ở nút &ldquo;Custom Fields&rdquo; trên thanh công cụ bảng.
                </div>
              ) : (
                customFields.map((cf) => {
                  const val = customValues[cf.key];
                  return (
                    <div key={cf._id}>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        {cf.name}{" "}
                        {cf.isRequired && (
                          <span className="text-[#ff3b30]">*</span>
                        )}
                      </label>

                      {cf.type === "checkbox" ? (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setCustomValues((p) => ({
                                ...p,
                                [cf.key]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded accent-[#007aff]"
                          />
                          <span>Đã đánh dấu</span>
                        </label>
                      ) : cf.type === "select" ? (
                        <select
                          value={typeof val === "string" ? val : ""}
                          onChange={(e) =>
                            setCustomValues((p) => ({
                              ...p,
                              [cf.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm"
                        >
                          <option value="">-- Chọn --</option>
                          {cf.options.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : cf.type === "multi_select" ? (
                        <div className="flex flex-wrap gap-1.5">
                          {cf.options.map((opt) => {
                            const selected = Array.isArray(val)
                              ? val.includes(opt.id)
                              : false;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  const curr = Array.isArray(val)
                                    ? (val as string[])
                                    : [];
                                  const next = selected
                                    ? curr.filter((x) => x !== opt.id)
                                    : [...curr, opt.id];
                                  setCustomValues((p) => ({
                                    ...p,
                                    [cf.key]: next,
                                  }));
                                }}
                                className={`rounded-full px-3 py-1 text-xs font-medium border ${
                                  selected
                                    ? "bg-[#007aff] text-white border-[#007aff]"
                                    : "bg-[#f5f5f7] text-[#48484a] border-black/10"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          type={
                            cf.type === "number"
                              ? "number"
                              : cf.type === "date"
                                ? "date"
                                : cf.type === "url"
                                  ? "url"
                                  : "text"
                          }
                          value={
                            val === undefined || val === null
                              ? ""
                              : String(val)
                          }
                          onChange={(e) =>
                            setCustomValues((p) => ({
                              ...p,
                              [cf.key]:
                                cf.type === "number"
                                  ? e.target.value === ""
                                    ? ""
                                    : Number(e.target.value)
                                  : e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-black/[0.06] px-6 py-3.5">
          <button
            type="button"
            onClick={handleToggleArchive}
            className="ios-press flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#ff3b30] hover:bg-[#ff3b30]/10"
          >
            {task.isArchived ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" /> Khôi phục
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" /> Lưu trữ
              </>
            )}
          </button>

          {tab !== "history" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-5 py-2 text-xs font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
