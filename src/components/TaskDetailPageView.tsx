"use client";

import { HelpTip } from "./HelpTip";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bot,
  Check,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type {
  CustomFieldDTO,
  GroupDTO,
  LearningRecordDTO,
  ListDTO,
  MasteryLevelDTO,
  StatusDTO,
  TaskDTO,
  WorkspaceDTO,
} from "@/types/tracker";
import { TaskLearningTimeline } from "./TaskLearningTimeline";

const AiUpdateModal = dynamic(() => import("./AiUpdateModal").then((m) => m.AiUpdateModal), { loading: LoadingPanel });

export function TaskDetailPageView({
  taskId,
  workspaces,
  lists,
  masteryLevels,
}: {
  taskId: string;
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
}) {
  const [task, setTask] = useState<TaskDTO | null>(null);
  const [groups, setGroups] = useState<GroupDTO[]>([]);
  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDTO[]>([]);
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
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState("");
  const [showAiUpdate, setShowAiUpdate] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await fetch(`/api/tasks/${taskId}?include=detail`);
      if (!res.ok) throw new Error("Task request failed");
      const bundle = await res.json();
      const t = bundle.task as TaskDTO;
      setError("");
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

      setGroups(bundle.groups);
      setStatuses(bundle.statuses);
      setCustomFields(bundle.customFields);
      setHistoryRecords(bundle.history.records);
      setEligibility(bundle.history.masteryEligibility);
    } catch {
      setError("Không tải được chi tiết công việc.");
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
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
      await loadAll();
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
  }

  if (!task) {
    return (
      <div className="mac-card rounded-3xl p-8 text-center text-sm text-[#86868b]">
        {error ? (
          <span role="alert">
            {error}{" "}
            <button type="button" onClick={loadAll} className="text-blue-500 underline">Thử lại</button>
          </span>
        ) : "Đang tải trang chi tiết nội dung học..."}
      </div>
    );
  }

  const workspace = workspaces.find((w) => w._id === task.workspaceId);
  const list = lists.find((l) => l._id === task.listId);
  const progress = task.checklistProgress || {
    completed: 0,
    total: 0,
    percent: 0,
  };

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#86868b]">
            <Link
              href={`/lists/${task.listId}`}
              className="inline-flex items-center gap-1 font-medium text-[#007aff] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại {list?.name || "List"}
            </Link>
            <span>·</span>
            <span>
              {workspace?.name || "Workspace"} / {list?.name || "List"}
            </span>
            {task.isArchived && (
              <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#b25e00]">
                Đã lưu trữ
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            {task.title}
            <HelpTip label="Chi tiết công việc">Nhấn Lưu để cập nhật thông tin. Các mục trong checklist được lưu ngay khi đánh dấu. Để đạt mức 3 trở lên, hãy ghi nhận hai lần thực hành độc lập ở hai ngày khác nhau.</HelpTip>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAiUpdate(true)}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-[#5856d6]/12 px-3.5 py-2 text-xs font-semibold text-[#5856d6] hover:bg-[#5856d6]/20"
          >
            <Bot className="h-4 w-4" />
            Cập nhật bằng AI
          </button>

          <button
            type="button"
            onClick={handleToggleArchive}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#ff3b30] hover:bg-[#ff3b30]/5"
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

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-5 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6] disabled:opacity-50"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5" /> Đã lưu
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />{" "}
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Single-Page Layout: Left (Info + Custom Fields + Learning History) & Right (Checklist) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6">
          {/* Card 1: Core Info */}
          <section className="mac-card rounded-3xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#1d1d1f]">
              Thông tin chi tiết
            </h2>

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

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                Ghi chú chung (ít thay đổi — nhật ký từng buổi học nằm ngay bên dưới)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}
          </section>

          {/* Card 2: Custom Fields (on same page!) */}
          {customFields.length > 0 && (
            <section className="mac-card rounded-3xl p-6 space-y-4">
              <h2 className="text-sm font-semibold text-[#1d1d1f]">
                Thuộc tính riêng ({customFields.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {customFields.map((cf) => {
                  const val = customValues[cf.key];
                  return (
                    <div key={cf._id}>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        {cf.name}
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
                          className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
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
                            val === undefined || val === null ? "" : String(val)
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
                          className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:border-[#007aff] focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Card 3: Learning History (directly on the same page!) */}
          <section className="mac-card rounded-3xl p-6">
            <TaskLearningTimeline
              taskId={task._id}
              taskTitle={task.title}
              workspaceId={task.workspaceId}
              currentMastery={task.masteryLevel}
              masteryLevels={masteryLevels}
              records={historyRecords}
              eligibility={eligibility}
              onReload={loadAll}
            />
          </section>
        </div>

        {/* Right Column: Checklist */}
        <aside className="mac-card rounded-3xl p-5 space-y-4 xl:sticky xl:top-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1d1d1f]">
              Checklist kiến thức ({progress.completed}/{progress.total})
            </h2>
            <span className="rounded-full bg-[#007aff]/10 px-2.5 py-0.5 text-xs font-semibold text-[#007aff]">
              {progress.percent}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
            <div
              className="h-full rounded-full bg-[#007aff] transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>

          <div className="space-y-1.5">
            {task.checklistItems.map((item) => (
              <div
                key={item._id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7]/80 dark:bg-white/[0.04] px-3 py-2.5 border border-black/[0.04] dark:border-white/[0.08]"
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
                    {item.isCompleted && (
                      <Check className="h-3 w-3 stroke-[3]" />
                    )}
                  </span>
                  <span
                    className={`text-xs ${
                      item.isCompleted
                        ? "line-through text-[#86868b]"
                        : "text-[#1d1d1f] font-medium"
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

          <div className="flex gap-2 pt-1">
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
              className="flex-1 rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs focus:bg-white focus:border-[#007aff] focus:outline-none"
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
              className="ios-press rounded-xl bg-[#007aff] px-3 py-2 text-xs font-medium text-white hover:bg-[#0066d6]"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </aside>
      </div>

      {showAiUpdate && (
        <AiUpdateModal
          listId={task.listId}
          taskId={task._id}
          onClose={() => setShowAiUpdate(false)}
          onApplied={loadAll}
        />
      )}
    </div>
  );
}
