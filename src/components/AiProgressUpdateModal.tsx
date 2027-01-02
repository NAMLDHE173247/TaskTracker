"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Bot, CheckCircle2, X } from "lucide-react";
import { serializeProgressScopeFilter } from "@/lib/domain/progress-scopes";
import type { AiPromptManifest } from "@/lib/services/ai-shared";
import type { GroupDTO, LearningSessionDTO, TaskDTO } from "@/types/tracker";
import { AiManifestPanel } from "./AiManifestPanel";
import { AiPromptCopyBox } from "./AiPromptCopyBox";
import { AiScopeSelector, type AiScopeValue } from "./AiScopeSelector";
import { HelpTip } from "./HelpTip";

interface ProgressPreviewItem {
  matched: boolean;
  ambiguous?: boolean;
  taskId?: string;
  taskTitle: string;
  taskType?: "main" | "daily";
  error?: string;
  currentStatus?: string;
  nextStatus?: string;
  statusFound?: boolean;
  masteryBefore?: number;
  masteryAfter?: number;
  masteryCheck?: { eligible: boolean; warning: string | null } | null;
  nextReviewBefore?: string | null;
  nextReviewAfter?: string | null;
  notesChanged?: boolean;
  notesAfter?: string;
  customValuesPatch?: Record<string, unknown>;
  customError?: string | null;
  checklistAdded?: string[];
  checklistSkippedDuplicates?: string[];
  checklistUpdated?: Array<{ id: string; title: string; isCompleted: boolean }>;
  checklistUnmatched?: Array<{ id?: string; title?: string; reason: string }>;
  checklistAmbiguous?: Array<{ id?: string; title?: string; reason: string }>;
  activities?: string;
  results?: string;
  mistakes?: string;
  reviewPoints?: string;
  assessment?: string;
  assistanceLevel?: string;
  masteryEvidence?: string;
  exercises?: Array<{
    title: string;
    score?: number;
    result?: string;
    codeUrl?: string;
    executionVerified?: boolean;
  }>;
  questions?: Array<{
    question: string;
    result?: string;
    feedback?: string;
  }>;
}

interface DuplicateWarning {
  existingSessionId: string;
  existingTitle: string;
  existingDate: string;
  reason: string;
}

interface ProgressPreviewResponse {
  kind: "progress";
  session: {
    sessionId?: string;
    title: string;
    sessionDate: string;
    startedAt?: string;
    endedAt?: string;
    durationMinutes?: number;
    summary?: string;
    strengths?: string;
    weaknesses?: string;
    effortScore?: number;
    resultScore?: number;
    forgettingRisk?: string;
    forgettingReason?: string;
    homework?: string;
    nextSessionPlan?: string;
    commitMessage?: string;
    auditNotes?: string;
    isUpdateExisting: boolean;
  };
  duplicateWarning: DuplicateWarning | null;
  items: ProgressPreviewItem[];
  payload: Record<string, unknown>;
}

export function AiProgressUpdateModal({
  listId,
  taskId,
  variant = "modal",
  onClose,
  onApplied,
}: {
  listId: string;
  taskId?: string;
  variant?: "modal" | "page";
  onClose: () => void;
  onApplied: () => void;
}) {
  const isPage = variant === "page";
  const [step, setStep] = useState<"prompt" | "preview" | "done">("prompt");
  const [groups, setGroups] = useState<GroupDTO[]>([]);
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [recentSessions, setRecentSessions] = useState<LearningSessionDTO[]>([]);
  const [scope, setScope] = useState<AiScopeValue>({
    mode: "all",
    groupIds: [],
    taskIds: [],
    checklistItemIds: [],
    sessionIds: [],
    includeCompletedChecklist: true,
    includeGroups: true,
    includeChecklists: true,
    includeSessions: true,
  });

  const [studyMinutes, setStudyMinutes] = useState<number>(60);
  const [studyMode, setStudyMode] = useState<"Ôn tập" | "Học mới" | "Luyện tập">("Ôn tập");
  const [topicSelection, setTopicSelection] = useState("");
  // R5.10: targetSessionId is SEPARATE from reference sessionIds!
  const [targetSessionId, setTargetSessionId] = useState("");

  const [promptText, setPromptText] = useState("");
  const [progressUpdatePrompt, setProgressUpdatePrompt] = useState("");
  const [manifest, setManifest] = useState<AiPromptManifest | null>(null);
  const [loadingPrompt, setLoadingPrompt] = useState(false);

  const [rawJson, setRawJson] = useState("");
  const [preview, setPreview] = useState<ProgressPreviewResponse | null>(null);
  const [overrides, setOverrides] = useState<
    Record<string, { confirm: boolean; reason: string }>
  >({});
  const [allowDuplicateSession, setAllowDuplicateSession] = useState(false);
  const [applyResult, setApplyResult] = useState<{
    updatedCount: number;
    isUpdatedExistingSession: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ai-context?listId=${encodeURIComponent(listId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((ctx) => {
        if (cancelled || !ctx) return;
        setGroups(ctx.groups || []);
        setTasks(ctx.tasks || []);
        setRecentSessions(ctx.recentSessions || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [listId]);

  const scopeQuery = useMemo(() => {
    const qs = serializeProgressScopeFilter({
      taskId,
      groupIds: !taskId ? scope.groupIds : undefined,
      taskIds: !taskId ? scope.taskIds : undefined,
      checklistItemIds: scope.checklistItemIds,
      sessionIds: scope.sessionIds,
      targetSessionId: targetSessionId || undefined,
      includeCompletedChecklist: scope.includeCompletedChecklist,
      includeGroups: scope.includeGroups,
      includeChecklists: scope.includeChecklists,
      includeSessions: scope.includeSessions,
    });
    qs.set("listId", listId);
    qs.set("minutes", String(studyMinutes));
    qs.set("studyMode", studyMode);
    if (studyMode === "Học mới" && topicSelection) {
      if (topicSelection.startsWith("group:")) {
        qs.set("topicGroupId", topicSelection.slice(6));
      } else if (topicSelection.startsWith("task:")) {
        qs.set("topicTaskId", topicSelection.slice(5));
      }
    }
    return qs.toString();
  }, [listId, taskId, scope, targetSessionId, studyMinutes, studyMode, topicSelection]);

  useEffect(() => {
    let cancelled = false;
    setLoadingPrompt(true);
    fetch(`/api/ai-progress/prompt?${scopeQuery}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.prompt) setPromptText(d.prompt);
        if (d.progressUpdatePrompt) setProgressUpdatePrompt(d.progressUpdatePrompt);
        if (d.manifest) setManifest(d.manifest);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPrompt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scopeQuery]);

  async function runPreview(text: string) {
    setError("");
    setAllowDuplicateSession(false);
    setOverrides({});
    setLoading(true);
    try {
      const res = await fetch("/api/ai-progress/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, rawText: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc dữ liệu JSON Tiến độ");
        return;
      }
      setPreview(data);
      setStep("preview");
    } finally {
      setLoading(false);
    }
  }

  async function handleSwitchToExistingSession(existingSessionId: string) {
    if (!preview) return;
    const cloned = structuredClone(preview.payload) as {
      session?: Record<string, unknown>;
    };
    cloned.session = {
      ...(cloned.session ?? {}),
      sessionId: existingSessionId,
    };
    const nextRaw = JSON.stringify(cloned, null, 2);
    setRawJson(nextRaw);
    await runPreview(nextRaw);
  }

  async function handleApply() {
    if (!preview) return;
    setError("");
    setLoading(true);
    try {
      // R5.1: overrides & allowDuplicateSession are sent OUTSIDE payload!
      const formattedOverrides: Record<string, { confirm: true; reason: string }> = {};
      for (const [tid, ov] of Object.entries(overrides)) {
        if (ov.confirm) {
          formattedOverrides[tid] = { confirm: true, reason: ov.reason };
        }
      }

      const res = await fetch("/api/ai-progress/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId,
          payload: preview.payload,
          ...(Object.keys(formattedOverrides).length > 0
            ? { overrides: formattedOverrides }
            : {}),
          ...(allowDuplicateSession ? { allowDuplicateSession: true } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể áp dụng cập nhật tiến độ");
        return;
      }
      setApplyResult({
        updatedCount: data.updatedCount || 0,
        isUpdatedExistingSession: Boolean(data.isUpdatedExistingSession),
      });
      setStep("done");
      onApplied();
    } finally {
      setLoading(false);
    }
  }

  const activeTasks = useMemo(() => tasks.filter((t) => !t.isArchived), [tasks]);
  const hasBlockingPreviewError = Boolean(
    preview &&
      (preview.items.some((i) => !i.matched || Boolean(i.customError)) ||
        (preview.duplicateWarning && !allowDuplicateSession))
  );

  return (
    <div
      className={
        isPage
          ? "w-full"
          : "fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4"
      }
    >
      <div
        className={
          isPage
            ? "w-full mac-card rounded-3xl p-6"
            : "w-full max-w-3xl mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto"
        }
      >
        <div className="mb-4 flex items-center justify-between border-b border-black/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            {isPage && (
              <button
                type="button"
                onClick={onClose}
                className="mr-1 inline-flex items-center gap-1 rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs font-medium text-[#48484a] hover:bg-[#f5f5f7]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay lại
              </button>
            )}
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#5856d6]/12 text-[#5856d6]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#1d1d1f]">
                Cập nhật tiến độ học bằng Prompt AI
                <HelpTip label="Quyền ghi Tiến độ">
                  Chỉ cập nhật Trạng thái, Mức thành thạo, Ngày ôn, Ghi chú, giá trị Thuộc tính riêng, isCompleted/thêm mới Checklist, Buổi học &amp; Nhật ký. JSON của AI không xóa dữ liệu cũ khi bỏ trống/null/rỗng.
                </HelpTip>
              </h2>
              <p className="text-xs text-[#86868b]">
                Copy Học tiếp (không /end) → cuối buổi bấm Copy cập nhật tiến độ → dán JSON (kind: &quot;progress&quot;)
              </p>
            </div>
          </div>
          {!isPage && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {step === "prompt" && (
          <div className={isPage ? "grid grid-cols-1 lg:grid-cols-3 gap-4 items-start" : "space-y-4"}>
            <div className={`rounded-2xl border border-[#5856d6]/25 bg-[#5856d6]/[0.04] p-4 space-y-3 ${isPage ? "lg:col-span-2" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-[#1d1d1f]">
                  Bước 1: Gửi Prompt học tập cho AI (ChatGPT / Gemini / Claude)
                </p>
                <p className="text-[11px] text-[#6e6e73]">
                  Đã kèm định nghĩa mức thành thạo, trạng thái, thuộc tính riêng, toàn bộ checklist có ID và lịch sử riêng từng học phần.
                </p>
              </div>

              <AiPromptCopyBox
                accentColor="purple"
                primaryLabel="Copy Học tiếp"
                primaryCopiedLabel="Đã copy Học tiếp"
                primaryTooltip="Mở chat mới, dán 1 lần là học được ngay (không kèm lệnh /end)."
                secondaryLabel="Copy cập nhật tiến độ"
                secondaryPreviewLabel="nội dung cập nhật tiến độ"
                secondaryCopiedLabel="Đã copy cập nhật tiến độ"
                secondaryTooltip="Gồm hướng dẫn chấm, thang điểm, quy tắc và mẫu JSON với ID thật của phạm vi đang chọn."
                primaryDescription="Mở chat mới, dán 1 lần là học được ngay (gồm vai trò, quy tắc chấm điểm & dữ liệu đầy đủ của phạm vi đã chọn — không kèm /end)."
                secondaryDescription="Gửi khi kết thúc buổi (hoặc bất cứ lúc nào) để AI xuất đúng 1 khối JSON kind: progress với ID thật."
                promptText={promptText}
                secondaryText={progressUpdatePrompt}
                loading={loadingPrompt}
              />

              {/* Session config + separate targetSessionId (R5.10) */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#5856d6]/15 pt-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#6e6e73]">Thời lượng:</span>
                  <select
                    value={studyMinutes}
                    onChange={(e) => setStudyMinutes(Number(e.target.value))}
                    className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] font-medium text-[#1d1d1f]"
                  >
                    <option value={30}>30 phút</option>
                    <option value={45}>45 phút</option>
                    <option value={60}>60 phút</option>
                    <option value={90}>90 phút</option>
                    <option value={120}>120 phút</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#6e6e73]">Chế độ:</span>
                  <select
                    value={studyMode}
                    onChange={(e) =>
                      setStudyMode(e.target.value as "Ôn tập" | "Học mới" | "Luyện tập")
                    }
                    className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] font-medium text-[#1d1d1f]"
                  >
                    <option value="Ôn tập">Ôn tập</option>
                    <option value="Học mới">Học mới</option>
                    <option value="Luyện tập">Luyện tập</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 min-w-[200px] flex-1">
                  <span className="text-[11px] font-medium text-[#6e6e73] shrink-0">
                    Buổi học đích:
                  </span>
                  <select
                    value={targetSessionId}
                    onChange={(e) => setTargetSessionId(e.target.value)}
                    className="w-full rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] text-[#1d1d1f]"
                  >
                    <option value="">Tạo buổi học mới</option>
                    {recentSessions.map((s) => (
                      <option key={s._id} value={s._id}>
                        Cập nhật: [{s.sessionDate}] {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                {studyMode === "Học mới" && !taskId && (
                  <select
                    value={topicSelection}
                    onChange={(e) => setTopicSelection(e.target.value)}
                    className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1 text-[11px] text-[#1d1d1f]"
                  >
                    <option value="">-- Chọn giai đoạn hoặc học phần trọng tâm --</option>
                    {groups.filter((g) => !g.isArchived).length > 0 && (
                      <optgroup label="Theo Giai đoạn">
                        {groups.filter((g) => !g.isArchived).map((g) => (
                          <option key={g._id} value={`group:${g._id}`}>
                            Giai đoạn: {g.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {activeTasks.length > 0 && (
                      <optgroup label="Theo Học phần">
                        {activeTasks.map((t) => (
                          <option key={t._id} value={`task:${t._id}`}>
                            Bài: {t.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}
              </div>

              {!taskId ? (
                <AiScopeSelector
                  accentColor="purple"
                  label="Phạm vi tiến độ"
                  allLabel="Tất cả tiến độ"
                  groups={groups}
                  tasks={tasks}
                  recentSessions={recentSessions}
                  showSessionsTab
                  manifest={manifest}
                  value={scope}
                  onChange={setScope}
                  loading={loadingPrompt}
                />
              ) : (
                <AiManifestPanel manifest={manifest} />
              )}
            </div>

            <div className={isPage ? "lg:col-span-1 lg:sticky lg:top-4 rounded-2xl border border-black/[0.08] bg-[#fafafc] p-4 space-y-3" : "space-y-3"}>
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
                  Bước 2: Dán khối JSON Tiến độ (<code className="rounded bg-black/[0.05] px-1 py-0.5 font-mono text-[11px]">&quot;kind&quot;: &quot;progress&quot;</code>)
                </label>
                <textarea
                  rows={isPage ? 12 : 6}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.target.value)}
                  placeholder={'{\n  "kind": "progress",\n  "session": { "title": "...", "sessionDate": "2027-01-02" },\n  "updates": [ ... ]\n}'}
                  className={`w-full resize-y rounded-2xl border border-[#5856d6]/35 bg-white p-3.5 font-mono text-xs focus:border-[#5856d6] focus:outline-none focus:ring-2 focus:ring-[#5856d6]/15 ${
                    isPage ? "min-h-[240px] max-h-[520px]" : "bg-[#f5f5f7] focus:bg-white"
                  }`}
                />
              </div>

              {error && (
                <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 text-sm text-[#6e6e73]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!rawJson.trim() || loading}
                  onClick={() => runPreview(rawJson)}
                  className="ios-press rounded-xl bg-[#5856d6] px-5 py-2 text-sm font-medium text-white hover:bg-[#4745b8] disabled:opacity-40"
                >
                  {loading ? "Đang phân tích..." : "Xem trước thay đổi"}
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "preview" && preview && (
          <div className="space-y-4">
            {preview.duplicateWarning && (
              <div className="rounded-2xl border border-[#ff9500]/40 bg-[#ff9500]/10 p-3.5 text-xs space-y-2">
                <p className="flex items-start gap-1.5 font-semibold text-[#9a5700]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  {preview.duplicateWarning.reason}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleSwitchToExistingSession(
                        preview.duplicateWarning!.existingSessionId
                      )
                    }
                    className="rounded-lg bg-[#007aff] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0066d6]"
                  >
                    Chuyển sang cập nhật buổi cũ
                  </button>
                  <label className="flex items-center gap-1.5 text-[#1d1d1f]">
                    <input
                      type="checkbox"
                      checked={allowDuplicateSession}
                      onChange={(e) => setAllowDuplicateSession(e.target.checked)}
                    />
                    Vẫn tạo buổi học mới
                  </label>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#f5f5f7] p-3.5 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#1d1d1f]">
                  {preview.session.isUpdateExisting
                    ? "Cập nhật buổi học có sẵn:"
                    : "Buổi học sẽ tạo:"}{" "}
                  {preview.session.title} ({preview.session.sessionDate})
                </p>
                <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                  {preview.session.durationMinutes !== undefined && (
                    <span className="rounded-full bg-white px-2 py-0.5">{preview.session.durationMinutes} phút</span>
                  )}
                  {preview.session.effortScore !== undefined && (
                    <span className="rounded-full bg-white px-2 py-0.5">Nỗ lực: {preview.session.effortScore}/10</span>
                  )}
                  {preview.session.resultScore !== undefined && (
                    <span className="rounded-full bg-white px-2 py-0.5">Kết quả: {preview.session.resultScore}/10</span>
                  )}
                  {preview.session.forgettingRisk && (
                    <span className="rounded-full bg-white px-2 py-0.5">Quên: {preview.session.forgettingRisk}</span>
                  )}
                </div>
              </div>
              {(preview.session.startedAt || preview.session.endedAt) && (
                <p className="text-[11px] text-[#6e6e73]">
                  Thời gian: {preview.session.startedAt || "—"} → {preview.session.endedAt || "—"}
                </p>
              )}
              {preview.session.summary && <p className="text-[#48484a]"><strong>Tóm tắt:</strong> {preview.session.summary}</p>}
              {preview.session.strengths && <p className="text-[#248a3d]"><strong>Điểm mạnh:</strong> {preview.session.strengths}</p>}
              {preview.session.weaknesses && <p className="text-[#b25e00]"><strong>Điểm yếu:</strong> {preview.session.weaknesses}</p>}
              {preview.session.forgettingReason && <p className="text-[#48484a]"><strong>Lý do nguy cơ quên:</strong> {preview.session.forgettingReason}</p>}
              {preview.session.homework && <p className="text-[#007aff]"><strong>Bài về nhà:</strong> {preview.session.homework}</p>}
              {preview.session.nextSessionPlan && <p className="text-[#48484a]"><strong>Kế hoạch buổi sau:</strong> {preview.session.nextSessionPlan}</p>}
              {preview.session.commitMessage && <p className="font-mono text-[10.5px] text-[#48484a]"><strong>Commit:</strong> {preview.session.commitMessage}</p>}
              {preview.session.auditNotes && <p className="text-[#6e6e73]"><strong>Audit:</strong> {preview.session.auditNotes}</p>}
            </div>

            <div className="space-y-3">
              {preview.items.map((item, idx) => {
                const key = item.taskId || `${item.taskTitle}-${idx}`;
                const ov = overrides[key] || { confirm: false, reason: "" };

                if (!item.matched) {
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#ff3b30]/30 bg-[#ff3b30]/8 p-3.5 text-xs text-[#ff3b30]"
                    >
                      {item.error}
                    </div>
                  );
                }

                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] pb-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-[#1d1d1f]">
                        {item.taskTitle}
                        {item.taskType === "daily" && (
                          <span className="rounded-full bg-[#ff9500]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9a5700]">
                            Hằng ngày
                          </span>
                        )}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-0.5 font-medium">
                          {item.currentStatus} <ArrowRight className="h-3 w-3" />{" "}
                          <strong className={item.statusFound ? "text-[#007aff]" : "text-[#ff9500]"}>
                            {item.nextStatus}
                          </strong>
                        </span>
                        <span className="rounded-full bg-[#5856d6]/10 px-2.5 py-0.5 font-semibold text-[#5856d6]">
                          Mức {item.masteryBefore} → {item.masteryAfter}
                        </span>
                        {item.nextReviewAfter && (
                          <span className="rounded-full bg-[#ff9500]/12 px-2.5 py-0.5 font-medium text-[#b25e00]">
                            Ôn: {item.nextReviewAfter}
                          </span>
                        )}
                        {item.assistanceLevel && (
                          <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10.5px]">
                            Hỗ trợ: {item.assistanceLevel}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.activities && <p><strong>Đã làm:</strong> {item.activities}</p>}
                    {item.results && <p><strong>Kết quả:</strong> {item.results}</p>}
                    {item.mistakes && <p className="text-[#ff3b30]"><strong>Lỗi sai:</strong> {item.mistakes}</p>}
                    {item.reviewPoints && <p className="text-[#b25e00]"><strong>Cần ôn:</strong> {item.reviewPoints}</p>}
                    {item.assessment && <p className="text-[#48484a]"><strong>Đánh giá:</strong> {item.assessment}</p>}
                    {item.masteryEvidence && <p className="text-[#48484a]"><strong>Bằng chứng:</strong> {item.masteryEvidence}</p>}
                    {item.notesChanged && item.notesAfter && (
                      <p className="text-[#48484a]"><strong>Ghi chú:</strong> {item.notesAfter}</p>
                    )}

                    {item.customValuesPatch && Object.keys(item.customValuesPatch).length > 0 && (
                      <p className="text-[#5856d6]">
                        <strong>Thuộc tính riêng:</strong>{" "}
                        {Object.entries(item.customValuesPatch)
                          .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
                          .join(", ")}
                      </p>
                    )}

                    {item.checklistAdded && item.checklistAdded.length > 0 && (
                      <p className="text-[#007aff]">
                        + Thêm checklist: {item.checklistAdded.join(", ")}
                      </p>
                    )}
                    {item.checklistSkippedDuplicates && item.checklistSkippedDuplicates.length > 0 && (
                      <p className="text-[#9a5700]">
                        Bỏ qua trùng tên: {item.checklistSkippedDuplicates.join(", ")}
                      </p>
                    )}
                    {item.checklistUpdated && item.checklistUpdated.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.checklistUpdated.map((c) => (
                          <span
                            key={c.id}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] ${
                              c.isCompleted
                                ? "bg-[#34c759]/15 text-[#248a3d]"
                                : "bg-black/[0.05] text-[#6e6e73]"
                            }`}
                          >
                            {c.isCompleted ? "✓" : "○"} {c.title}
                          </span>
                        ))}
                      </div>
                    )}
                    {((item.checklistUnmatched?.length ?? 0) > 0 ||
                      (item.checklistAmbiguous?.length ?? 0) > 0) && (
                      <p className="text-[#b25e00]">
                        ⚠{" "}
                        {[
                          ...(item.checklistUnmatched ?? []),
                          ...(item.checklistAmbiguous ?? []),
                        ]
                          .map((x) => x.reason)
                          .join("; ")}
                      </p>
                    )}

                    {item.exercises && item.exercises.length > 0 && (
                      <div className="rounded-xl bg-[#f5f5f7] p-2.5 space-y-1">
                        <p className="font-semibold text-[#1d1d1f]">
                          Bài tập ({item.exercises.length}):
                        </p>
                        {item.exercises.map((ex, i) => (
                          <p key={i} className="text-[11px] text-[#48484a]">
                            • <strong>{ex.title}</strong>
                            {ex.score !== undefined ? ` — ${ex.score}/100` : ""}
                            {ex.executionVerified ? " · Đã chạy xác minh" : ""}
                            {ex.result ? ` · ${ex.result}` : ""}
                            {ex.codeUrl ? ` · ${ex.codeUrl}` : ""}
                          </p>
                        ))}
                      </div>
                    )}

                    {item.questions && item.questions.length > 0 && (
                      <div className="rounded-xl bg-[#f5f5f7] p-2.5 space-y-1">
                        <p className="font-semibold text-[#1d1d1f]">
                          Câu hỏi ({item.questions.length}):
                        </p>
                        {item.questions.map((q, i) => (
                          <p key={i} className="text-[11px] text-[#48484a]">
                            • {q.result ? `[${q.result}] ` : ""}
                            {q.question}
                          </p>
                        ))}
                      </div>
                    )}

                    {item.masteryCheck && !item.masteryCheck.eligible && (
                      <div className="rounded-xl border border-[#ff9500]/40 bg-[#ff9500]/10 p-3 space-y-2">
                        <p className="flex items-start gap-1.5 text-[#b25e00] font-medium">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          {item.masteryCheck.warning}
                        </p>
                        <label className="flex items-center gap-2 text-[#1d1d1f]">
                          <input
                            type="checkbox"
                            checked={ov.confirm}
                            onChange={(e) =>
                              setOverrides((p) => ({
                                ...p,
                                [key]: { ...ov, confirm: e.target.checked },
                              }))
                            }
                          />
                          Ghi đè nâng mức và lưu lý do
                        </label>
                        {ov.confirm && (
                          <input
                            value={ov.reason}
                            onChange={(e) =>
                              setOverrides((p) => ({
                                ...p,
                                [key]: { ...ov, reason: e.target.value },
                              }))
                            }
                            placeholder="Nhập lý do ghi đè..."
                            className="w-full rounded-xl border border-[#ff9500]/40 bg-white px-3 py-1.5 text-xs"
                          />
                        )}
                      </div>
                    )}

                    {item.customError && (
                      <p className="text-[#ff3b30]">{item.customError}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep("prompt")}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73] hover:bg-black/5"
              >
                Quay lại sửa JSON
              </button>
              <button
                type="button"
                disabled={loading || hasBlockingPreviewError}
                onClick={handleApply}
                className="ios-press rounded-xl bg-[#34c759] px-5 py-2 text-sm font-medium text-white hover:bg-[#2db34f] disabled:opacity-40"
              >
                {loading ? "Đang cập nhật..." : "Xác nhận cập nhật tiến độ"}
              </button>
            </div>
          </div>
        )}

        {step === "done" && applyResult && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-[#34c759] mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-[#1d1d1f]">
                {applyResult.isUpdatedExistingSession
                  ? "Đã cập nhật buổi học & tiến độ!"
                  : "Đã lưu buổi học mới & cập nhật tiến độ!"}
              </h3>
              <p className="text-sm text-[#6e6e73] mt-1">
                Đã đồng bộ <strong>{applyResult.updatedCount}</strong> học phần.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="ios-press rounded-xl bg-[#5856d6] px-5 py-2 text-sm font-medium text-white"
            >
              Hoàn tất
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
