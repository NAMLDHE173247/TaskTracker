"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Blocks, CheckCircle2, X } from "lucide-react";
import { serializeProgressScopeFilter } from "@/lib/domain/progress-scopes";
import type { AiPromptManifest } from "@/lib/services/ai-shared";
import type { GroupDTO, TaskDTO } from "@/types/tracker";
import { AiManifestPanel } from "./AiManifestPanel";
import { AiPromptCopyBox } from "./AiPromptCopyBox";
import { AiScopeSelector, type AiScopeValue } from "./AiScopeSelector";
import { HelpTip } from "./HelpTip";

interface StructureGroupChange {
  action: "create" | "update" | "archive" | "restore";
  matched: boolean;
  groupId?: string;
  name: string;
  newName?: string;
  color?: string;
  description?: string;
  position?: number;
  error?: string;
}

interface StructureCustomFieldChange {
  action: "create" | "update" | "archive";
  key: string;
  name: string;
  type?: string;
  isRequired?: boolean;
  error?: string;
}

interface StructureTaskChange {
  action: "create" | "update" | "archive" | "restore";
  matched: boolean;
  taskId?: string;
  taskType: "main" | "daily";
  title: string;
  newTitle?: string;
  groupBefore: string;
  groupAfter: string;
  willCreateGroup: boolean;
  position?: number;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  descriptionChanged: boolean;
  knowledgeChanged: boolean;
  practiceChanged: boolean;
  relatedTasks: string[];
  customValuesPatch?: Record<string, unknown>;
  customError?: string | null;
  checklistAdded: string[];
  checklistSkippedDuplicates: string[];
  checklistRenamed: Array<{ from: string; to: string }>;
  checklistRemoved: string[];
  checklistUnmatched: Array<{ ref: string; reason: string }>;
  checklistAmbiguous: Array<{ ref: string; reason: string }>;
  error?: string;
}

interface StructurePreviewResponse {
  kind: "structure";
  summary: string;
  groupChanges: StructureGroupChange[];
  customFieldChanges: StructureCustomFieldChange[];
  taskChanges: StructureTaskChange[];
  payload: Record<string, unknown>;
}

interface StructureApplySummary {
  createdGroups: number;
  updatedGroups: number;
  archivedGroups: number;
  restoredGroups: number;
  createdCustomFields: number;
  updatedCustomFields: number;
  archivedCustomFields: number;
  createdTasks: number;
  updatedTasks: number;
  archivedTasks: number;
  restoredTasks: number;
}

function actionBadge(action: string) {
  switch (action) {
    case "create":
      return { cls: "bg-[#34c759]/15 text-[#248a3d]", label: "+ Tạo mới" };
    case "archive":
      return { cls: "bg-[#ff3b30]/15 text-[#ff3b30]", label: "Lưu trữ" };
    case "restore":
      return { cls: "bg-[#ff9500]/15 text-[#9a5700]", label: "Khôi phục" };
    default:
      return { cls: "bg-[#007aff]/12 text-[#007aff]", label: "Cập nhật" };
  }
}

export function AiStructureUpdateModal({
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

  const [promptText, setPromptText] = useState("");
  const [jsonTemplate, setJsonTemplate] = useState("");
  const [manifest, setManifest] = useState<AiPromptManifest | null>(null);
  const [loadingPrompt, setLoadingPrompt] = useState(false);

  const [rawJson, setRawJson] = useState("");
  const [preview, setPreview] = useState<StructurePreviewResponse | null>(null);
  const [summary, setSummary] = useState<StructureApplySummary | null>(null);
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
      includeCompletedChecklist: scope.includeCompletedChecklist,
      includeGroups: scope.includeGroups,
      includeChecklists: scope.includeChecklists,
    });
    qs.set("listId", listId);
    return qs.toString();
  }, [listId, taskId, scope]);

  useEffect(() => {
    let cancelled = false;
    setLoadingPrompt(true);
    fetch(`/api/ai-structure/prompt?${scopeQuery}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.prompt) setPromptText(d.prompt);
        if (d.jsonTemplate) setJsonTemplate(d.jsonTemplate);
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

  async function handlePreview() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai-structure/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, rawText: rawJson }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc dữ liệu JSON Thành phần");
        return;
      }
      setPreview(data);
      setStep("preview");
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    if (!preview) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai-structure/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, payload: preview.payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể áp dụng cập nhật thành phần");
        return;
      }
      setSummary({
        createdGroups: data.createdGroups || 0,
        updatedGroups: data.updatedGroups || 0,
        archivedGroups: data.archivedGroups || 0,
        restoredGroups: data.restoredGroups || 0,
        createdCustomFields: data.createdCustomFields || 0,
        updatedCustomFields: data.updatedCustomFields || 0,
        archivedCustomFields: data.archivedCustomFields || 0,
        createdTasks: data.createdTasks || 0,
        updatedTasks: data.updatedTasks || 0,
        archivedTasks: data.archivedTasks || 0,
        restoredTasks: data.restoredTasks || 0,
      });
      setStep("done");
      onApplied();
    } finally {
      setLoading(false);
    }
  }

  const hasErrors = Boolean(
    preview &&
      (preview.groupChanges.some((g) => Boolean(g.error)) ||
        preview.customFieldChanges.some((c) => Boolean(c.error)) ||
        preview.taskChanges.some((t) => Boolean(t.error)))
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
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#007aff]/12 text-[#007aff]">
              <Blocks className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#1d1d1f]">
                Cập nhật thành phần bằng Prompt AI
                <HelpTip label="Quyền ghi Thành phần">
                  Chỉ cập nhật Giai đoạn/Nhóm, định nghĩa Thuộc tính riêng, cấu trúc Học phần (tên, nhóm, mô tả, kiến thức, thực hành, lịch, liên kết, giá trị thuộc tính riêng) và khung Checklist (thêm/đổi tên/đổi vị trí/xóa). Không sửa trạng thái học, mức thành thạo, lịch ôn, ghi chú hay isCompleted.
                </HelpTip>
              </h2>
              <p className="text-xs text-[#86868b]">
                Thêm/sửa/di chuyển/lưu trữ/khôi phục Giai đoạn, Custom Fields, Học phần &amp; Checklist khung (kind: &quot;structure&quot;)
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
            <div className={`rounded-2xl border border-[#007aff]/25 bg-[#007aff]/[0.04] p-4 space-y-3 ${isPage ? "lg:col-span-2" : ""}`}>
              <div>
                <p className="text-xs font-semibold text-[#1d1d1f]">
                  Bước 1: Gửi Prompt thành phần cho AI (ChatGPT / Gemini / Claude)
                </p>
                <p className="text-[11px] text-[#6e6e73]">
                  Đã kèm danh sách Giai đoạn, Custom Fields, Học phần (gồm cả daily &amp; mục đã lưu trữ để khôi phục) và đầy đủ Checklist có ID.
                </p>
              </div>

              <AiPromptCopyBox
                accentColor="blue"
                primaryLabel="Copy Prompt thành phần"
                primaryCopiedLabel="Đã copy Prompt"
                primaryTooltip="Copy toàn bộ prompt kiến trúc lộ trình học + danh sách thành phần đang chọn."
                secondaryLabel="Copy mẫu JSON trả về"
                secondaryPreviewLabel="mẫu JSON trả về"
                secondaryCopiedLabel="Đã copy mẫu JSON"
                secondaryTooltip="Chỉ copy khung JSON kind: structure để nhắc AI xuất lại đúng định dạng."
                primaryDescription='AI sẽ đề xuất thêm/sửa/di chuyển Giai đoạn, Thuộc tính riêng & Học phần để bạn duyệt trước, sau đó gõ "xuất JSON".'
                secondaryDescription="Dùng khi bạn chỉ muốn nhắc AI xuất lại đúng định dạng JSON thành phần."
                promptText={promptText}
                secondaryText={jsonTemplate ? `\`\`\`json\n${jsonTemplate}\n\`\`\`` : ""}
                loading={loadingPrompt}
              />

              {!taskId ? (
                <AiScopeSelector
                  accentColor="blue"
                  label="Phạm vi thành phần"
                  allLabel="Tất cả thành phần"
                  groups={groups}
                  tasks={tasks}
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
                  Bước 2: Dán khối JSON Thành phần (<code className="rounded bg-black/[0.05] px-1 py-0.5 font-mono text-[11px]">&quot;kind&quot;: &quot;structure&quot;</code>)
                </label>
                <textarea
                  rows={isPage ? 12 : 6}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.target.value)}
                  placeholder={'{\n  "kind": "structure",\n  "summary": "Tách Method, thêm thuộc tính Repo",\n  "groups": [ ... ],\n  "customFields": [ ... ],\n  "tasks": [ ... ]\n}'}
                  className={`w-full resize-y rounded-2xl border border-[#007aff]/35 bg-white p-3.5 font-mono text-xs focus:border-[#007aff] focus:outline-none focus:ring-2 focus:ring-[#007aff]/15 ${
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
                  onClick={handlePreview}
                  className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-40"
                >
                  {loading ? "Đang phân tích..." : "Xem trước thay đổi"}
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "preview" && preview && (
          <div className="space-y-4">
            {preview.summary && (
              <div className="rounded-2xl bg-[#f5f5f7] p-3.5 text-xs font-semibold text-[#1d1d1f]">
                Tóm tắt: {preview.summary}
              </div>
            )}

            {preview.groupChanges.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Giai đoạn / Nhóm ({preview.groupChanges.length})
                </h3>
                {preview.groupChanges.map((g, idx) => {
                  const badge = actionBadge(g.action);
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3 text-xs space-y-1 ${
                        g.error
                          ? "border-[#ff3b30]/30 bg-[#ff3b30]/8 text-[#ff3b30]"
                          : "border-black/[0.08] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="font-semibold text-[#1d1d1f]">
                          {g.name}
                          {g.newName ? ` → ${g.newName}` : ""}
                        </span>
                        {g.color && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#6e6e73]">
                            <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: g.color }} />
                            {g.color}
                          </span>
                        )}
                        {g.position !== undefined && (
                          <span className="text-[11px] text-[#6e6e73]">pos={g.position}</span>
                        )}
                      </div>
                      {g.description && <p className="text-[#48484a]">{g.description}</p>}
                      {g.error && <p>{g.error}</p>}
                    </div>
                  );
                })}
              </div>
            )}

            {preview.customFieldChanges.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Thuộc tính riêng ({preview.customFieldChanges.length})
                </h3>
                {preview.customFieldChanges.map((cf, idx) => {
                  const badge = actionBadge(cf.action);
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                        cf.error
                          ? "border-[#ff3b30]/30 bg-[#ff3b30]/8 text-[#ff3b30]"
                          : "border-black/[0.08] bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="font-semibold text-[#1d1d1f]">{cf.name}</span>
                        <code className="rounded bg-black/[0.05] px-1.5 py-0.5 text-[10.5px]">{cf.key}</code>
                        {cf.type && <span className="text-[#6e6e73]">({cf.type})</span>}
                      </div>
                      {cf.error && <span>{cf.error}</span>}
                    </div>
                  );
                })}
              </div>
            )}

            {preview.taskChanges.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Học phần ({preview.taskChanges.length})
                </h3>
                {preview.taskChanges.map((t, idx) => {
                  const badge = actionBadge(t.action);
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                        t.error
                          ? "border-[#ff3b30]/30 bg-[#ff3b30]/8 text-[#ff3b30]"
                          : "border-black/[0.08] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-semibold text-[#1d1d1f]">
                            {t.title}
                            {t.newTitle ? ` → ${t.newTitle}` : ""}
                          </span>
                          {t.taskType === "daily" && (
                            <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#9a5700]">
                              Hằng ngày
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] text-[#48484a]">
                          {t.action === "create" ? (
                            <>Giai đoạn: <strong>{t.groupAfter}</strong>{t.willCreateGroup && " (tạo mới)"}</>
                          ) : t.groupBefore !== t.groupAfter ? (
                            <>{t.groupBefore} <ArrowRight className="h-3 w-3" /> <strong className="text-[#007aff]">{t.groupAfter}</strong>{t.willCreateGroup && " (tạo mới)"}</>
                          ) : (
                            <>Giai đoạn: {t.groupAfter}</>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10.5px] text-[#48484a]">
                        {t.position !== undefined && <span className="rounded bg-black/[0.05] px-1.5 py-0.5">pos={t.position}</span>}
                        {t.dueDate && <span className="rounded bg-black/[0.05] px-1.5 py-0.5">Hạn: {t.dueDate}</span>}
                        {(t.startTime || t.endTime) && <span className="rounded bg-black/[0.05] px-1.5 py-0.5">Giờ: {t.startTime || "?"}–{t.endTime || "?"}</span>}
                        {t.descriptionChanged && <span className="rounded bg-[#007aff]/10 px-1.5 py-0.5 text-[#007aff]">Cập nhật mô tả</span>}
                        {t.knowledgeChanged && <span className="rounded bg-[#007aff]/10 px-1.5 py-0.5 text-[#007aff]">Cập nhật kiến thức</span>}
                        {t.practiceChanged && <span className="rounded bg-[#007aff]/10 px-1.5 py-0.5 text-[#007aff]">Cập nhật thực hành</span>}
                        {t.relatedTasks.length > 0 && <span className="rounded bg-black/[0.05] px-1.5 py-0.5">Liên kết: {t.relatedTasks.join(", ")}</span>}
                        {t.customValuesPatch && Object.keys(t.customValuesPatch).length > 0 && (
                          <span className="rounded bg-[#5856d6]/10 px-1.5 py-0.5 text-[#5856d6]">
                            Thuộc tính: {Object.keys(t.customValuesPatch).join(", ")}
                          </span>
                        )}
                      </div>

                      {t.checklistAdded.length > 0 && (
                        <p className="text-[#248a3d]">+ Thêm checklist: {t.checklistAdded.join(", ")}</p>
                      )}
                      {t.checklistSkippedDuplicates.length > 0 && (
                        <p className="text-[#9a5700]">Bỏ qua trùng tên: {t.checklistSkippedDuplicates.join(", ")}</p>
                      )}
                      {t.checklistRenamed.length > 0 && (
                        <p className="text-[#007aff]">
                          ✎ Đổi tên: {t.checklistRenamed.map((r) => `"${r.from}" → "${r.to}"`).join(", ")}
                        </p>
                      )}
                      {t.checklistRemoved.length > 0 && (
                        <p className="text-[#ff3b30]">- Xóa checklist: {t.checklistRemoved.join(", ")}</p>
                      )}
                      {(t.checklistUnmatched.length > 0 || t.checklistAmbiguous.length > 0) && (
                        <p className="text-[#b25e00]">
                          ⚠ {[...t.checklistUnmatched, ...t.checklistAmbiguous].map((x) => x.reason).join("; ")}
                        </p>
                      )}
                      {t.error && <p>{t.error}</p>}
                    </div>
                  );
                })}
              </div>
            )}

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
                disabled={loading || hasErrors}
                onClick={handleApply}
                className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-40"
              >
                {loading ? "Đang cập nhật..." : "Xác nhận cập nhật thành phần"}
              </button>
            </div>
          </div>
        )}

        {step === "done" && summary && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-[#34c759] mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-[#1d1d1f]">
                Đã cập nhật xong thành phần!
              </h3>
              <p className="text-sm text-[#6e6e73] mt-1">
                Nhóm: +{summary.createdGroups} tạo, {summary.updatedGroups} sửa, {summary.archivedGroups} lưu trữ, {summary.restoredGroups} khôi phục · Thuộc tính: +{summary.createdCustomFields} tạo, {summary.updatedCustomFields} sửa, {summary.archivedCustomFields} lưu trữ · Học phần: +{summary.createdTasks} tạo, {summary.updatedTasks} sửa, {summary.archivedTasks} lưu trữ, {summary.restoredTasks} khôi phục.
              </p>
            </div>
            <button
              type="button"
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
