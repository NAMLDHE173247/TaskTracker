"use client";

import { ActionTip, HelpTip } from "./HelpTip";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Blocks,
  Bot,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Layers,
  X,
} from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  buildProgressDayScopes,
  buildProgressWeekScopes,
} from "@/lib/domain/progress-scopes";
import type { GroupDTO, TaskDTO } from "@/types/tracker";

interface PreviewItem {
  matched: boolean;
  taskId?: string;
  taskTitle: string;
  error?: string;
  currentStatus?: string;
  nextStatus?: string;
  statusFound?: boolean;
  masteryBefore?: number;
  masteryAfter?: number;
  masteryCheck?: {
    eligible: boolean;
    warning: string | null;
  } | null;
  nextReviewBefore?: string | null;
  nextReviewAfter?: string | null;
  matchedCheckChanges?: Array<{
    title: string;
    isCompleted: boolean;
    found: boolean;
  }>;
  newChecklistItems?: string[];
  results?: string;
  activities?: string;
  mistakes?: string;
  customError?: string | null;
  rawUpdate: Record<string, unknown>;
}

interface PreviewResponse {
  session: {
    title: string;
    sessionDate: string;
    summary?: string;
  };
  items: PreviewItem[];
  payload: {
    session?: Record<string, unknown>;
    updates: Array<Record<string, unknown>>;
  };
}

interface StructureGroupChange {
  action: "create" | "update" | "archive";
  matched: boolean;
  groupId?: string;
  name: string;
  newName?: string;
  color?: string;
  position?: number;
  error?: string;
}

interface StructureTaskChange {
  action: "create" | "update" | "archive";
  matched: boolean;
  taskId?: string;
  title: string;
  newTitle?: string;
  groupBefore: string;
  groupAfter: string;
  willCreateGroup: boolean;
  position?: number;
  checklistAdded: string[];
  checklistRemoved: string[];
  error?: string;
}

interface StructurePreviewResponse {
  mode: "structure";
  summary: string;
  groupChanges: StructureGroupChange[];
  taskChanges: StructureTaskChange[];
  payload: Record<string, unknown>;
}

interface StructureApplySummary {
  createdGroups: number;
  updatedGroups: number;
  archivedGroups: number;
  createdTasks: number;
  updatedTasks: number;
  archivedTasks: number;
}

function buildScopeQuery(
  listId: string,
  filter: {
    taskId?: string;
    taskIds?: string[];
    groupIds?: string[];
    scopeLabel?: string;
  }
) {
  const qs = new URLSearchParams({ listId });
  if (filter.taskId) qs.set("taskId", filter.taskId);
  if (filter.taskIds?.length) qs.set("taskIds", filter.taskIds.join(","));
  if (filter.groupIds?.length) qs.set("groupIds", filter.groupIds.join(","));
  if (filter.scopeLabel) qs.set("scopeLabel", filter.scopeLabel);
  return qs.toString();
}

export function AiUpdateModal({
  listId,
  taskId,
  initialMode = "progress",
  groups: initialGroups,
  tasks: initialTasks,
  onClose,
  onApplied,
}: {
  listId: string;
  taskId?: string;
  initialMode?: "progress" | "structure";
  groups?: GroupDTO[];
  tasks?: TaskDTO[];
  onClose: () => void;
  onApplied: () => void;
}) {
  const [mode, setMode] = useState<"progress" | "structure">(initialMode);
  const [step, setStep] = useState<"prompt" | "preview" | "done">("prompt");
  const [bundleGroups, setBundleGroups] = useState<GroupDTO[]>(
    initialGroups ?? []
  );
  const [bundleTasks, setBundleTasks] = useState<TaskDTO[]>(
    initialTasks ?? []
  );
  const [scopeMode, setScopeMode] = useState<"all" | "day" | "week">("all");
  const [selectedDayId, setSelectedDayId] = useState<string>("");
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");

  const [promptText, setPromptText] = useState("");
  const [backupEndPrompt, setBackupEndPrompt] = useState("");
  const [jsonTemplate, setJsonTemplate] = useState("");
  const [promptTaskCount, setPromptTaskCount] = useState<number | null>(null);
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedBackupEnd, setCopiedBackupEnd] = useState(false);
  const [copiedJsonTemplate, setCopiedJsonTemplate] = useState(false);
  const [studyMinutes, setStudyMinutes] = useState<number>(60);
  const [studyMode, setStudyMode] = useState<"Ôn tập" | "Học mới">("Ôn tập");
  const [topicSelection, setTopicSelection] = useState<string>("");
  const [copyNotice, setCopyNotice] = useState("");
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [rawJson, setRawJson] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [structurePreview, setStructurePreview] =
    useState<StructurePreviewResponse | null>(null);
  const [structureSummary, setStructureSummary] =
    useState<StructureApplySummary | null>(null);
  const [overrides, setOverrides] = useState<
    Record<string, { confirm: boolean; reason: string }>
  >({});
  const [applyCount, setApplyCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function switchMode(nextMode: "progress" | "structure") {
    if (nextMode === mode) return;
    setMode(nextMode);
    setStep("prompt");
    setRawJson("");
    setPreview(null);
    setStructurePreview(null);
    setStructureSummary(null);
    setError("");
    setCopiedPrompt(false);
    setCopiedBackupEnd(false);
    setCopiedJsonTemplate(false);
    setCopyNotice("");
  }

  useEffect(() => {
    if (taskId || (initialGroups !== undefined && initialTasks !== undefined)) {
      return;
    }
    fetch(`/api/lists/${listId}/bundle?includeArchived=false`)
      .then((r) => (r.ok ? r.json() : null))
      .then((bundle) => {
        if (!bundle) return;
        setBundleGroups(bundle.groups || []);
        setBundleTasks(bundle.tasks || []);
      })
      .catch(() => {});
  }, [listId, taskId, initialGroups, initialTasks]);

  const resolvedGroups = initialGroups ?? bundleGroups;
  const resolvedTasks = initialTasks ?? bundleTasks;

  const dayScopes = useMemo(
    () => buildProgressDayScopes(resolvedGroups, resolvedTasks),
    [resolvedGroups, resolvedTasks]
  );
  const weekScopes = useMemo(
    () => buildProgressWeekScopes(resolvedGroups, resolvedTasks),
    [resolvedGroups, resolvedTasks]
  );
  const activeTasks = useMemo(
    () => resolvedTasks.filter((t) => !t.isArchived),
    [resolvedTasks]
  );

  useEffect(() => {
    if (scopeMode === "day") {
      const valid =
        dayScopes.some((d) => d.id === selectedDayId) ||
        activeTasks.some((t) => `task:${t._id}` === selectedDayId);
      if (!valid) {
        const first =
          dayScopes[0]?.id ||
          (activeTasks[0] ? `task:${activeTasks[0]._id}` : "");
        if (first) setSelectedDayId(first);
      }
    } else if (scopeMode === "week") {
      const valid =
        weekScopes.weeks.some((w) => w.id === selectedWeekId) ||
        weekScopes.groupScopes.some((g) => g.id === selectedWeekId);
      if (!valid) {
        const first =
          weekScopes.weeks[0]?.id || weekScopes.groupScopes[0]?.id || "";
        if (first) setSelectedWeekId(first);
      }
    }
  }, [
    scopeMode,
    dayScopes,
    weekScopes,
    activeTasks,
    selectedDayId,
    selectedWeekId,
  ]);

  const activeScopeFilter = useMemo(() => {
    if (taskId) return { taskId };
    if (scopeMode === "day") {
      const day = dayScopes.find((d) => d.id === selectedDayId);
      if (day) return { taskIds: day.taskIds, scopeLabel: day.label };
      const single = activeTasks.find((t) => `task:${t._id}` === selectedDayId);
      if (single) return { taskId: single._id, scopeLabel: single.title };
    }
    if (scopeMode === "week") {
      const week = weekScopes.weeks.find((w) => w.id === selectedWeekId);
      if (week) return { groupIds: week.groupIds, scopeLabel: week.label };
      const grp = weekScopes.groupScopes.find((g) => g.id === selectedWeekId);
      if (grp) return { groupIds: grp.groupIds, scopeLabel: grp.label };
    }
    return {};
  }, [
    taskId,
    scopeMode,
    dayScopes,
    weekScopes,
    activeTasks,
    selectedDayId,
    selectedWeekId,
  ]);

  const scopeQueryString = useMemo(
    () => buildScopeQuery(listId, activeScopeFilter),
    [listId, activeScopeFilter]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingPrompt(true);
    const extra = new URLSearchParams();
    if (mode === "progress") {
      extra.set("minutes", String(studyMinutes));
      extra.set("studyMode", studyMode);
      if (studyMode === "Học mới" && topicSelection) {
        if (topicSelection.startsWith("group:")) {
          extra.set("topicGroupId", topicSelection.slice(6));
        } else if (topicSelection.startsWith("task:")) {
          extra.set("topicTaskId", topicSelection.slice(5));
        }
      }
    }
    const extraStr = extra.toString();
    fetch(
      `/api/ai-update/prompt?${scopeQueryString}&mode=${mode}${extraStr ? `&${extraStr}` : ""}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.prompt) setPromptText(d.prompt);
        if (d.backupEndPrompt) setBackupEndPrompt(d.backupEndPrompt);
        if (d.jsonTemplate) setJsonTemplate(d.jsonTemplate);
        if (typeof d.taskCount === "number") setPromptTaskCount(d.taskCount);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPrompt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scopeQueryString, mode, studyMinutes, studyMode, topicSelection]);

  async function copyBackupEndOnly() {
    if (!backupEndPrompt) return;
    setCopyNotice("");
    const ok = await copyTextToClipboard(backupEndPrompt);
    if (ok) {
      setCopiedBackupEnd(true);
      setTimeout(() => setCopiedBackupEnd(false), 2000);
    } else {
      setShowPrompt(true);
      setCopyNotice(
        "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (Cmd+C) từ khung Prompt bên dưới."
      );
    }
  }

  async function copyJsonTemplateOnly() {
    const content = jsonTemplate
      ? `\`\`\`json\n${jsonTemplate}\n\`\`\``
      : "";
    if (!content) return;
    setCopyNotice("");
    const ok = await copyTextToClipboard(content);
    if (ok) {
      setCopiedJsonTemplate(true);
      setTimeout(() => setCopiedJsonTemplate(false), 2000);
    } else {
      setShowPrompt(true);
      setCopyNotice(
        "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (Cmd+C) từ khung Prompt bên dưới."
      );
    }
  }

  async function copyPromptOnly() {
    if (!promptText) return;
    setCopyNotice("");
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } else {
      setShowPrompt(true);
      setCopyNotice(
        "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (Cmd+C) từ khung Prompt bên dưới."
      );
      setTimeout(() => {
        promptTextareaRef.current?.focus();
        promptTextareaRef.current?.select();
      }, 50);
    }
  }

  async function handlePreview() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai-update/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, rawText: rawJson, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc dữ liệu JSON từ AI");
        return;
      }
      if (mode === "structure") {
        setStructurePreview(data);
        setPreview(null);
      } else {
        setPreview(data);
        setStructurePreview(null);
      }
      setStep("preview");
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    if (mode === "structure") {
      if (!structurePreview) return;
      setError("");
      setLoading(true);
      try {
        const res = await fetch("/api/ai-update/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listId,
            mode: "structure",
            payload: structurePreview.payload,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Không thể áp dụng cập nhật thành phần");
          return;
        }
        setApplyCount(data.updatedCount || 0);
        setStructureSummary({
          createdGroups: data.createdGroups || 0,
          updatedGroups: data.updatedGroups || 0,
          archivedGroups: data.archivedGroups || 0,
          createdTasks: data.createdTasks || 0,
          updatedTasks: data.updatedTasks || 0,
          archivedTasks: data.archivedTasks || 0,
        });
        setStep("done");
        onApplied();
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!preview) return;
    setError("");
    setLoading(true);
    try {
      const patchedUpdates = preview.payload.updates.map((u, idx) => {
        const key = String(u.taskId || u.taskTitle || idx);
        const ov = overrides[key];
        if (ov?.confirm) {
          return {
            ...u,
            confirmOverride: true,
            masteryOverrideReason: ov.reason,
          };
        }
        return u;
      });

      const res = await fetch("/api/ai-update/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId,
          mode: "progress",
          payload: {
            ...preview.payload,
            updates: patchedUpdates,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể áp dụng cập nhật");
        return;
      }
      setApplyCount(data.updatedCount || 0);
      setStep("done");
      onApplied();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="mb-4 space-y-3 border-b border-black/[0.06] pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                  mode === "structure"
                    ? "bg-[#007aff]/12 text-[#007aff]"
                    : "bg-[#5856d6]/12 text-[#5856d6]"
                }`}
              >
                {mode === "structure" ? (
                  <Blocks className="h-5 w-5" />
                ) : (
                  <Bot className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  {mode === "structure"
                    ? "Cập nhật thành phần bằng Prompt AI"
                    : "Cập nhật tiến độ học bằng Prompt AI"}
                  <HelpTip label="Cập nhật bằng AI">Sao chép lời nhắc sang công cụ AI bạn dùng. Dán kết quả JSON vào đây, xem trước và kiểm tra các mục sẽ thay đổi trước khi áp dụng.</HelpTip>
                </h2>
                <p className="text-xs text-[#86868b]">
                  {mode === "structure"
                    ? "Copy prompt cho AI → Dán JSON kết quả để thêm/sửa/di chuyển Giai đoạn, Nội dung học & Checklist khung"
                    : "Copy prompt cho ChatGPT/Gemini → Dán JSON kết quả vào đây để tự cập nhật Thành thạo, Trạng thái, Checklist, Ngày ôn & Lịch sử"}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!taskId && (
            <div className="inline-flex rounded-xl bg-black/[0.05] p-1">
              <button
                type="button"
                onClick={() => switchMode("structure")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === "structure"
                    ? "bg-white text-[#007aff] shadow-xs"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                <Blocks className="h-3.5 w-3.5" />
                Dạng 1: Cập nhật thành phần
              </button>
              <button
                type="button"
                onClick={() => switchMode("progress")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === "progress"
                    ? "bg-white text-[#5856d6] shadow-xs"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                Dạng 2: Cập nhật tiến độ học
              </button>
            </div>
          )}
        </div>

        {step === "prompt" && (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                mode === "structure"
                  ? "border-[#007aff]/25 bg-[#007aff]/[0.04]"
                  : "border-[#5856d6]/25 bg-[#5856d6]/[0.04]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1d1d1f]">
                    Bước 1: Gửi Prompt chuẩn này cho AI thứ 3 (ChatGPT / Gemini / Claude)
                  </p>
                  <p className="text-[11px] text-[#6e6e73]">
                    {mode === "structure"
                      ? "Prompt đã kèm danh sách Giai đoạn (Groups), Nội dung học (Tasks), Checklist khung và cấu trúc JSON cập nhật thành phần."
                      : "Prompt đã kèm danh sách Task ID, Checklist hiện tại, Trạng thái hợp lệ và cấu trúc JSON bắt buộc."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <ActionTip
                    label={mode === "progress" ? "Copy Học tiếp" : "Copy Prompt thành phần"}
                    description={
                      mode === "progress"
                        ? "Mở chat mới và dán 1 lần là học được ngay (đã gồm Vai trò, Dữ liệu chọn lọc và /end)."
                        : "Copy Prompt cập nhật cấu trúc Giai đoạn, Nội dung học & Checklist khung."
                    }
                  >
                    <button
                      type="button"
                      disabled={!promptText || loadingPrompt}
                      onClick={copyPromptOnly}
                      className={`ios-press flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                        mode === "structure"
                          ? "bg-[#007aff] hover:bg-[#0066d6]"
                          : "bg-[#5856d6] hover:bg-[#4745b8]"
                      }`}
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="h-3.5 w-3.5" />{" "}
                          {mode === "progress" ? "Đã copy Học tiếp" : "Đã copy Prompt"}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />{" "}
                          {mode === "progress" ? "Copy Học tiếp" : "Copy Prompt thành phần"}
                        </>
                      )}
                    </button>
                  </ActionTip>

                  {mode === "progress" ? (
                    <ActionTip
                      label="Kết thúc buổi (dự phòng)"
                      description="Dùng khi chat quá dài và AI quên mẫu JSON kết thúc buổi."
                    >
                      <button
                        type="button"
                        disabled={!backupEndPrompt || loadingPrompt}
                        onClick={copyBackupEndOnly}
                        className="ios-press flex items-center gap-1 rounded-xl bg-[#ff9500]/12 border border-[#ff9500]/25 px-3 py-1.5 text-xs font-medium text-[#9a5700] hover:bg-[#ff9500]/20 disabled:opacity-50"
                      >
                        {copiedBackupEnd ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#34c759]" /> Đã copy Kết thúc buổi
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#ff9500]" /> Kết thúc buổi (dự phòng)
                          </>
                        )}
                      </button>
                    </ActionTip>
                  ) : (
                    <ActionTip
                      label="Copy mẫu JSON trả về"
                      description="Chỉ copy riêng khung JSON mẫu để gửi AI hoặc dán import vào Bước 2."
                    >
                      <button
                        type="button"
                        disabled={!jsonTemplate || loadingPrompt}
                        onClick={copyJsonTemplateOnly}
                        className="ios-press flex items-center gap-1 rounded-xl bg-white border border-black/10 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                      >
                        {copiedJsonTemplate ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#34c759]" /> Đã copy mẫu JSON
                          </>
                        ) : (
                          <>
                            <Code2 className="h-3.5 w-3.5 text-[#007aff]" /> Copy mẫu JSON trả về
                          </>
                        )}
                      </button>
                    </ActionTip>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] px-3 py-2 text-[11px] leading-relaxed text-[#48484a] space-y-0.5">
                {mode === "progress" ? (
                  <>
                    <p>
                      <strong className="text-[#5856d6]">• Copy Học tiếp:</strong> Mở chat mới, dán 1 lần là học được ngay (đã kèm quy tắc chấm điểm, dữ liệu trọng tâm &amp; mẫu JSON). Kết thúc buổi bằng cách gõ <code className="font-semibold text-[#1d1d1f]">/end</code>.
                    </p>
                    <p>
                      <strong className="text-[#9a5700]">• Kết thúc buổi (dự phòng):</strong> Chỉ dùng khi cuộc trò chuyện quá dài khiến AI quên mẫu JSON ở cuối buổi.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong className="text-[#007aff]">• Copy Prompt thành phần:</strong> AI sẽ đề xuất thêm/sửa/di chuyển Giai đoạn &amp; Bài học để bạn duyệt trước, sau đó gõ <code className="font-semibold text-[#1d1d1f]">xuất JSON</code>.
                    </p>
                    <p>
                      <strong className="text-[#1d1d1f]">• Copy mẫu JSON trả về:</strong> Dùng khi bạn chỉ muốn nhắc AI xuất lại đúng định dạng JSON thành phần.
                    </p>
                  </>
                )}
              </div>

              {!taskId && mode === "progress" && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#5856d6]/15 pt-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#6e6e73]">
                      Thời lượng:
                    </span>
                    <select
                      value={studyMinutes}
                      onChange={(e) => setStudyMinutes(Number(e.target.value))}
                      className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] font-medium text-[#1d1d1f]"
                    >
                      <option value={30}>30 phút</option>
                      <option value={45}>45 phút</option>
                      <option value={60}>60 phút</option>
                      <option value={90}>90 phút</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#6e6e73]">
                      Chế độ:
                    </span>
                    <select
                      value={studyMode}
                      onChange={(e) =>
                        setStudyMode(e.target.value as "Ôn tập" | "Học mới")
                      }
                      className="rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] font-medium text-[#1d1d1f]"
                    >
                      <option value="Ôn tập">Ôn tập</option>
                      <option value="Học mới">Học mới</option>
                    </select>
                  </div>
                  {studyMode === "Học mới" && (
                    <select
                      value={topicSelection}
                      onChange={(e) => setTopicSelection(e.target.value)}
                      className="flex-1 min-w-[180px] rounded-lg border border-black/10 bg-white px-2.5 py-1 text-[11px] text-[#1d1d1f]"
                    >
                      <option value="">-- Chọn giai đoạn hoặc bài học --</option>
                      {resolvedGroups.filter((g) => !g.isArchived).length > 0 && (
                        <optgroup label="Theo Giai đoạn">
                          {resolvedGroups
                            .filter((g) => !g.isArchived)
                            .map((g) => (
                              <option key={g._id} value={`group:${g._id}`}>
                                Giai đoạn: {g.name}
                              </option>
                            ))}
                        </optgroup>
                      )}
                      {activeTasks.length > 0 && (
                        <optgroup label="Theo Bài học">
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
              )}

              {!taskId && (
                <div className="space-y-2 border-t border-[#5856d6]/15 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#6e6e73] mr-1">
                      Phạm vi tiến độ:
                    </span>
                    <button
                      type="button"
                      onClick={() => setScopeMode("all")}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        scopeMode === "all"
                          ? "bg-[#5856d6] text-white"
                          : "bg-white border border-black/10 text-[#48484a] hover:bg-black/5"
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setScopeMode("day")}
                      disabled={dayScopes.length === 0 && activeTasks.length === 0}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-40 ${
                        scopeMode === "day"
                          ? "bg-[#007aff] text-white"
                          : "bg-white border border-black/10 text-[#48484a] hover:bg-black/5"
                      }`}
                    >
                      <CalendarDays className="h-3 w-3" />
                      Theo ngày
                    </button>
                    <button
                      type="button"
                      onClick={() => setScopeMode("week")}
                      disabled={
                        weekScopes.weeks.length === 0 &&
                        weekScopes.groupScopes.length === 0
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-40 ${
                        scopeMode === "week"
                          ? "bg-[#5856d6] text-white"
                          : "bg-white border border-black/10 text-[#48484a] hover:bg-black/5"
                      }`}
                    >
                      <CalendarRange className="h-3 w-3" />
                      Theo tuần / nhóm
                    </button>
                    {promptTaskCount !== null && (
                      <span className="ml-auto text-[11px] text-[#6e6e73]">
                        {loadingPrompt
                          ? "Đang cập nhật prompt..."
                          : `Đang chọn: ${promptTaskCount} mục`}
                      </span>
                    )}
                  </div>

                  {scopeMode === "day" && (
                    <select
                      value={selectedDayId}
                      onChange={(e) => setSelectedDayId(e.target.value)}
                      className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs text-[#1d1d1f] focus:border-[#007aff] focus:outline-none"
                    >
                      {dayScopes.length > 0 && (
                        <optgroup label="Gộp theo Ngày (đủ các nhóm trong ngày)">
                          {dayScopes.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.label} ({d.taskCount} mục: {d.sublabel})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {activeTasks.length > 0 && (
                        <optgroup label="Từng bài / mục riêng lẻ">
                          {activeTasks.map((t) => (
                            <option key={t._id} value={`task:${t._id}`}>
                              {t.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}

                  {scopeMode === "week" && (
                    <select
                      value={selectedWeekId}
                      onChange={(e) => setSelectedWeekId(e.target.value)}
                      className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs text-[#1d1d1f] focus:border-[#5856d6] focus:outline-none"
                    >
                      {weekScopes.weeks.length > 0 && (
                        <optgroup label="Gộp cả Tuần">
                          {weekScopes.weeks.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.label} ({w.taskCount} mục: {w.groupNames.join(", ")})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {weekScopes.groupScopes.length > 0 && (
                        <optgroup label="Theo từng nhóm / giai đoạn">
                          {weekScopes.groupScopes.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label} ({g.taskCount} mục)
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowPrompt((v) => !v)}
                className="text-xs font-medium text-[#5856d6] hover:underline"
              >
                {showPrompt ? "Ẩn nội dung Prompt" : "Xem nội dung Prompt gửi cho AI"}
              </button>

              {showPrompt && (
                <div className="space-y-1.5">
                  {copyNotice && (
                    <p className="rounded-lg bg-[#ff9500]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#9a5700]">
                      {copyNotice}
                    </p>
                  )}
                  <textarea
                    ref={promptTextareaRef}
                    readOnly
                    rows={10}
                    value={promptText}
                    onClick={(e) => e.currentTarget.select()}
                    className="w-full rounded-xl border border-black/10 bg-white p-3 font-mono text-[11px] text-[#1d1d1f] focus:border-[#5856d6] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
                Bước 2: Dán khối JSON mà AI thứ 3 vừa trả về
              </label>
              <textarea
                rows={9}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                placeholder={
                  mode === "structure"
                    ? '{\n  "summary": "Tách Method, thêm bài OOP",\n  "groups": [ ... ],\n  "tasks": [ ... ]\n}'
                    : '{\n  "session": { "title": "...", "sessionDate": "2026-12-19" },\n  "updates": [ ... ]\n}'
                }
                className="w-full rounded-2xl border border-black/10 bg-[#f5f5f7] p-3.5 font-mono text-xs focus:bg-white focus:border-[#5856d6] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73]"
              >
                Hủy
              </button>
              <button
                disabled={!rawJson.trim() || loading}
                onClick={handlePreview}
                className="ios-press rounded-xl bg-[#5856d6] px-5 py-2 text-sm font-medium text-white hover:bg-[#4745b8] disabled:opacity-40"
              >
                {loading ? "Đang phân tích..." : "Xem trước thay đổi"}
              </button>
            </div>
          </div>
        )}

        {step === "preview" && mode === "structure" && structurePreview && (
          <div className="space-y-4">
            {structurePreview.summary && (
              <div className="rounded-2xl bg-[#f5f5f7] p-3.5 text-xs">
                <p className="font-semibold text-[#1d1d1f]">
                  Tóm tắt thay đổi: {structurePreview.summary}
                </p>
              </div>
            )}

            {structurePreview.groupChanges.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Giai đoạn / Nhóm ({structurePreview.groupChanges.length})
                </h3>
                <div className="space-y-2">
                  {structurePreview.groupChanges.map((g, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                        g.error
                          ? "border-[#ff3b30]/30 bg-[#ff3b30]/8 text-[#ff3b30]"
                          : "border-black/[0.08] bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            g.action === "create"
                              ? "bg-[#34c759]/15 text-[#248a3d]"
                              : g.action === "archive"
                                ? "bg-[#ff3b30]/15 text-[#ff3b30]"
                                : "bg-[#007aff]/12 text-[#007aff]"
                          }`}
                        >
                          {g.action === "create"
                            ? "+ Tạo mới"
                            : g.action === "archive"
                              ? "Lưu trữ"
                              : "Cập nhật"}
                        </span>
                        <span className="font-semibold text-[#1d1d1f]">
                          {g.name}
                          {g.newName ? ` → ${g.newName}` : ""}
                        </span>
                      </div>
                      {g.error && <span>{g.error}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {structurePreview.taskChanges.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Nội dung học ({structurePreview.taskChanges.length})
                </h3>
                <div className="space-y-2.5">
                  {structurePreview.taskChanges.map((t, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                        t.error
                          ? "border-[#ff3b30]/30 bg-[#ff3b30]/8 text-[#ff3b30]"
                          : "border-black/[0.08] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              t.action === "create"
                                ? "bg-[#34c759]/15 text-[#248a3d]"
                                : t.action === "archive"
                                  ? "bg-[#ff3b30]/15 text-[#ff3b30]"
                                  : "bg-[#007aff]/12 text-[#007aff]"
                            }`}
                          >
                            {t.action === "create"
                              ? "+ Tạo mới"
                              : t.action === "archive"
                                ? "Lưu trữ"
                                : "Cập nhật"}
                          </span>
                          <span className="font-semibold text-[#1d1d1f]">
                            {t.title}
                            {t.newTitle ? ` → ${t.newTitle}` : ""}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] text-[#48484a]">
                          {t.action === "create" ? (
                            <>
                              Giai đoạn: <strong>{t.groupAfter}</strong>
                              {t.willCreateGroup && " (tạo mới)"}
                            </>
                          ) : t.groupBefore !== t.groupAfter ? (
                            <>
                              {t.groupBefore} <ArrowRight className="h-3 w-3" />{" "}
                              <strong className="text-[#007aff]">
                                {t.groupAfter}
                              </strong>
                              {t.willCreateGroup && " (tạo mới)"}
                            </>
                          ) : (
                            <>Giai đoạn: {t.groupAfter}</>
                          )}
                        </span>
                      </div>

                      {t.checklistAdded.length > 0 && (
                        <p className="text-[#007aff]">
                          + Thêm checklist: {t.checklistAdded.join(", ")}
                        </p>
                      )}
                      {t.checklistRemoved.length > 0 && (
                        <p className="text-[#ff3b30]">
                          - Xóa checklist: {t.checklistRemoved.join(", ")}
                        </p>
                      )}
                      {t.error && <p>{t.error}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <button
                onClick={() => setStep("prompt")}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73] hover:bg-black/5"
              >
                Quay lại sửa JSON
              </button>
              <button
                disabled={
                  loading ||
                  structurePreview.groupChanges.some((g) => Boolean(g.error)) ||
                  structurePreview.taskChanges.some((t) => Boolean(t.error))
                }
                onClick={handleApply}
                className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-40"
              >
                {loading ? "Đang cập nhật..." : "Xác nhận cập nhật thành phần"}
              </button>
            </div>
          </div>
        )}

        {step === "preview" && mode === "progress" && preview && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#f5f5f7] p-3.5 text-xs space-y-1">
              <p className="font-semibold text-[#1d1d1f]">
                Buổi học sẽ tạo: {preview.session.title} ({preview.session.sessionDate})
              </p>
              {preview.session.summary && (
                <p className="text-[#48484a]">{preview.session.summary}</p>
              )}
            </div>

            <div className="space-y-3">
              {preview.items.map((item, idx) => {
                const key = String(
                  item.taskId || item.rawUpdate?.taskTitle || idx
                );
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
                    className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] pb-2">
                      <span className="text-sm font-semibold text-[#1d1d1f]">
                        {item.taskTitle}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-0.5 font-medium">
                          {item.currentStatus} <ArrowRight className="h-3 w-3" />{" "}
                          <strong className={item.statusFound ? "text-[#007aff]" : "text-[#ff9500]"}>
                            {item.nextStatus}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#5856d6]/10 px-2.5 py-0.5 font-semibold text-[#5856d6]">
                          Mức {item.masteryBefore} → {item.masteryAfter}
                        </span>
                        {item.nextReviewAfter && (
                          <span className="rounded-full bg-[#ff9500]/12 px-2.5 py-0.5 font-medium text-[#b25e00]">
                            Ôn: {item.nextReviewAfter}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.results && (
                      <p className="text-[#1d1d1f]">
                        <strong>Kết quả gần nhất:</strong> {item.results}
                      </p>
                    )}
                    {item.activities && (
                      <p className="text-[#48484a]">
                        <strong>Đã làm:</strong> {item.activities}
                      </p>
                    )}
                    {item.mistakes && (
                      <p className="text-[#ff3b30]">
                        <strong>Lỗi sai:</strong> {item.mistakes}
                      </p>
                    )}

                    {item.matchedCheckChanges &&
                      item.matchedCheckChanges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.matchedCheckChanges.map((c, i) => (
                            <span
                              key={i}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] ${
                                !c.found
                                  ? "bg-[#ff9500]/15 text-[#b25e00]"
                                  : c.isCompleted
                                    ? "bg-[#34c759]/15 text-[#248a3d]"
                                    : "bg-black/[0.05] text-[#6e6e73]"
                              }`}
                            >
                              {c.isCompleted ? "✓" : "○"} {c.title}
                              {!c.found && " (chưa khớp tên)"}
                            </span>
                          ))}
                        </div>
                      )}

                    {item.newChecklistItems &&
                      item.newChecklistItems.length > 0 && (
                        <p className="text-[#007aff]">
                          + Thêm checklist: {item.newChecklistItems.join(", ")}
                        </p>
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
                onClick={() => setStep("prompt")}
                className="rounded-xl px-4 py-2 text-sm text-[#6e6e73] hover:bg-black/5"
              >
                Quay lại sửa JSON
              </button>
              <button
                disabled={
                  loading || preview.items.some((i) => !i.matched || i.customError)
                }
                onClick={handleApply}
                className="ios-press rounded-xl bg-[#34c759] px-5 py-2 text-sm font-medium text-white hover:bg-[#2db34f] disabled:opacity-40"
              >
                {loading ? "Đang cập nhật..." : "Xác nhận cập nhật tiến độ"}
              </button>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-[#34c759] mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-[#1d1d1f]">
                {mode === "structure"
                  ? "Đã cập nhật xong thành phần bảng học!"
                  : "Đã cập nhật xong tiến độ!"}
              </h3>
              <p className="text-sm text-[#6e6e73] mt-1">
                {mode === "structure" && structureSummary ? (
                  <>
                    Giai đoạn: +{structureSummary.createdGroups} tạo,{" "}
                    {structureSummary.updatedGroups} sửa,{" "}
                    {structureSummary.archivedGroups} lưu trữ · Nội dung học: +
                    {structureSummary.createdTasks} tạo,{" "}
                    {structureSummary.updatedTasks} sửa,{" "}
                    {structureSummary.archivedTasks} lưu trữ.
                  </>
                ) : (
                  <>
                    Đã đồng bộ <strong>{applyCount}</strong> task (trạng thái, mức thành thạo, checklist, ngày ôn &amp; lịch sử buổi học).
                  </>
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white"
            >
              Hoàn tất
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
