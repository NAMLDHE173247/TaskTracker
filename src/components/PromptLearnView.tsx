"use client";

import { HelpTip } from "./HelpTip";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Edit3,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { ListDTO, TaskDTO, WorkspaceDTO } from "@/types/tracker";
import { DEFAULT_STEP3_TSV } from "@/lib/domain/default-prompts";

const AiProgressUpdateModal = dynamic(() => import("./AiProgressUpdateModal").then((m) => m.AiProgressUpdateModal), { loading: LoadingPanel });

function hasLegacyEndInTemplate(tpl: {
  systemPrompt?: string;
  startSessionPrompt?: string;
  endSessionPrompt?: string;
} | null): boolean {
  if (!tpl) return false;
  const sys = tpl.systemPrompt ?? "";
  const start = tpl.startSessionPrompt ?? "";
  const end = tpl.endSessionPrompt ?? "";
  const hasEnd = (s: string) => /\/end\b/i.test(s) || /KẾT THÚC BUỔI/i.test(s);
  if (hasEnd(sys) || hasEnd(start) || hasEnd(end)) return true;
  if (end.trim() && !/"kind"\s*:\s*"progress"/.test(end)) return true;
  return false;
}

interface PromptTemplateDTO {
  _id: string;
  name: string;
  slug: string;
  domain: string;
  description: string;
  systemPrompt: string;
  startSessionPrompt: string;
  endSessionPrompt: string;
  isDefault: boolean;
}

const SLASH_COMMANDS = [
  { cmd: "/nop ", label: "/nop", desc: "Nộp code + log chạy + cấp gợi ý" },
  { cmd: "/bi ", label: "/bi", desc: "Xin gợi ý cấp (a)" },
  { cmd: "/bi (b) ", label: "/bi (b)", desc: "Gợi ý chỉ vị trí sai" },
  { cmd: "/loi ", label: "/loi", desc: "Gửi code + lỗi để AI hỏi ngược" },
  { cmd: "/hoc ", label: "/hoc", desc: "Học khái niệm mới (<= 10 dòng)" },
  { cmd: "/feynman ", label: "/feynman", desc: "Tự giải thích để AI soi lỗ hổng" },
  { cmd: "/check ", label: "/check", desc: "Xin 1 bài mini / câu bẫy" },
];

export function PromptLearnView({
  workspaces,
  lists,
}: {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
}) {
  const activeLists = useMemo(
    () => lists.filter((l) => !l.isArchived && l.defaultView !== "daily"),
    [lists]
  );

  const [templates, setTemplates] = useState<PromptTemplateDTO[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedListId, setSelectedListId] = useState<string>("");

  // Dynamic session parameters
  const todayIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const defaultDdMm = `${todayIso.slice(8, 10)}/${todayIso.slice(5, 7)}`;

  const [studyDate, setStudyDate] = useState(defaultDdMm);
  const [minutes, setMinutes] = useState<number>(60);
  const [studyMode, setStudyMode] = useState("Ôn tập");
  const [topic, setTopic] = useState("");
  const [listTasks, setListTasks] = useState<TaskDTO[]>([]);
  const [progressMarkdown, setProgressMarkdown] = useState("");
  const [jsonPromptBlock, setJsonPromptBlock] = useState("");
  const [step3Format, setStep3Format] = useState<"json" | "tsv">("json");

  // Edit template fields
  const [editMode, setEditMode] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftSystem, setDraftSystem] = useState("");
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [saving, setSaving] = useState(false);

  // New template modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("general");

  // Copy feedback + AI Update modal
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAiUpdate, setShowAiUpdate] = useState(false);

  const loadTemplates = useCallback(async () => {
    const res = await fetch("/api/prompts");
    if (!res.ok) return;
    const data = await res.json();
    const items = (data.prompts || []) as PromptTemplateDTO[];
    setTemplates(items);
    setSelectedTemplateId((prev) => {
      if (items.length === 0) return "";
      return prev && items.some((t) => t._id === prev) ? prev : items[0]._id;
    });
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (!selectedListId && activeLists.length > 0) {
      setSelectedListId(activeLists[0]._id);
    }
  }, [activeLists, selectedListId]);

  const currentTemplate = useMemo(
    () => templates.find((t) => t._id === selectedTemplateId) || templates[0] || null,
    [templates, selectedTemplateId]
  );

  useEffect(() => {
    if (!currentTemplate) return;
    setDraftName(currentTemplate.name);
    setDraftSystem(currentTemplate.systemPrompt);
    setDraftStart(currentTemplate.startSessionPrompt);
    setDraftEnd(currentTemplate.endSessionPrompt);
  }, [currentTemplate]);

  const loadListContext = useCallback(async (listId: string) => {
    if (!listId) return;
    const [tRes, sumRes, aiRes] = await Promise.all([
      fetch(`/api/tasks?listId=${listId}&taskType=main&compact=true`),
      fetch(`/api/export/summary?listId=${listId}`),
      fetch(`/api/ai-progress/prompt?listId=${listId}`),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      setListTasks(td.tasks || []);
    }
    if (sumRes.ok) {
      const sd = await sumRes.json();
      setProgressMarkdown(sd.markdown || "");
    }
    if (aiRes.ok) {
      const ad = await aiRes.json();
      setJsonPromptBlock((ad.progressUpdatePrompt || "") as string);
    }
  }, []);

  useEffect(() => {
    if (selectedListId) {
      loadListContext(selectedListId);
    }
  }, [selectedListId, loadListContext]);

  const renderedStartPrompt = useMemo(() => {
    const base = draftStart || "";
    const progressText =
      progressMarkdown.trim() || "[Chưa có dữ liệu tiến độ trong List này]";
    return base
      .replaceAll("{{DATE}}", studyDate || defaultDdMm)
      .replaceAll("{{MINUTES}}", String(minutes))
      .replaceAll("{{MODE}}", studyMode)
      .replaceAll("{{TOPIC}}", topic.trim() || "(Theo điểm yếu / lịch ôn ưu tiên)")
      .replaceAll("{{PROGRESS_DATA}}", progressText);
  }, [draftStart, studyDate, defaultDdMm, minutes, studyMode, topic, progressMarkdown]);

  const renderedEndPrompt = useMemo(() => {
    if (step3Format === "json" && jsonPromptBlock.trim()) {
      return jsonPromptBlock;
    }
    const base = draftEnd || "";
    return base.replaceAll("{{STEP3_FORMAT}}", DEFAULT_STEP3_TSV);
  }, [draftEnd, step3Format, jsonPromptBlock]);

  const templateHasLegacyEnd = useMemo(
    () => hasLegacyEndInTemplate(currentTemplate),
    [currentTemplate]
  );

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function handleResetDefault() {
    if (!currentTemplate) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/prompts/${currentTemplate._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToDefault: true }),
      });
      if (res.ok) {
        setEditMode(false);
        await loadTemplates();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTemplate() {
    if (!currentTemplate) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/prompts/${currentTemplate._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draftName,
          systemPrompt: draftSystem,
          startSessionPrompt: draftStart,
          endSessionPrompt: draftEnd,
        }),
      });
      if (res.ok) {
        setEditMode(false);
        await loadTemplates();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await fetch("/api/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        domain: newDomain,
        systemPrompt: draftSystem,
        startSessionPrompt: draftStart,
        endSessionPrompt: draftEnd,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setShowNewModal(false);
      setNewName("");
      await loadTemplates();
      setSelectedTemplateId(d.prompt._id);
    }
  }

  async function handleDeleteTemplate(id: string) {
    if (templates.length <= 1) return;
    await fetch(`/api/prompts/${id}`, { method: "DELETE" });
    setSelectedTemplateId("");
    await loadTemplates();
  }

  const wsMap = new Map(workspaces.map((w) => [w._id, w.name]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            Prompt Learn
            <HelpTip label="Prompt Learn">Chọn danh sách và chủ đề, rồi sao chép lời nhắc bắt đầu vào cuộc trò chuyện với AI. Cuối buổi, dùng lời nhắc kết thúc để tổng hợp kết quả và kiểm tra trước khi cập nhật.</HelpTip>
          </h1>
          <p className="text-sm text-[#6e6e73] mt-0.5">
            Bộ prompt linh hoạt gắn trực tiếp với tiến độ &amp; nhật ký của bạn trong TaskTracker
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedListId && (
            <Link
              href={`/lists/${selectedListId}/ai-progress`}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-[#5856d6]/12 px-3.5 py-2 text-xs font-semibold text-[#5856d6] hover:bg-[#5856d6]/20"
            >
              <Bot className="h-4 w-4" />
              Dán JSON cập nhật tiến độ
            </Link>
          )}
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`ios-press flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              editMode
                ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff]"
                : "border-black/[0.08] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            {editMode ? "Đang chỉnh sửa mẫu" : "Sửa mẫu Prompt"}
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6]"
          >
            <Plus className="h-4 w-4" />
            Tạo bộ Prompt mới
          </button>
        </div>
      </div>

      {/* Template Switcher Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {templates.map((tpl) => {
            const active = tpl._id === currentTemplate?._id;
            return (
              <div key={tpl._id} className="flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl._id);
                    setEditMode(false);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#007aff] text-white shadow-xs"
                      : "bg-white border border-black/[0.08] text-[#48484a] hover:bg-[#f5f5f7]"
                  }`}
                >
                  {tpl.name}
                </button>
                {active && templates.length > 1 && !tpl.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tpl._id)}
                    className="ml-1 rounded-full p-1 text-[#86868b] hover:text-[#ff3b30]"
                    title="Xóa bộ prompt này"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {currentTemplate?.isDefault && (
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="ios-press flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
            title="Khôi phục bộ prompt mặc định mới nhất"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5856d6]" />
            Khôi phục mặc định
          </button>
        )}

        {editMode && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveTemplate}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-[#34c759] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2db34f]"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Đang lưu..." : "Lưu thay đổi bộ Prompt"}
          </button>
        )}
      </div>

      {/* Dynamic Session Context Bar */}
      <div className="mac-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
            Cấu hình nhanh buổi học (tự điền vào Prompt Bắt đầu &amp; Kết thúc)
          </p>
          <span className="text-xs text-[#6e6e73]">
            Đang gắn dữ liệu từ:{" "}
            <strong className="text-[#1d1d1f]">
              {activeLists.find((l) => l._id === selectedListId)?.name || "—"}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
              Bảng tiến độ (List)
            </label>
            <select
              value={selectedListId}
              onChange={(e) => {
                setSelectedListId(e.target.value);
                setTopic("");
              }}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            >
              {activeLists.map((l) => (
                <option key={l._id} value={l._id}>
                  {wsMap.get(l.workspaceId) || "WS"} / {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
              Ngày học (dd/mm)
            </label>
            <input
              value={studyDate}
              onChange={(e) => setStudyDate(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
              Thời gian có (phút)
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.05] p-1">
              {[30, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutes(m)}
                  className={`rounded-lg py-1 text-xs font-medium ${
                    minutes === m
                      ? "bg-white text-[#1d1d1f] shadow-xs"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
              Chế độ hôm nay
            </label>
            <select
              value={studyMode}
              onChange={(e) => setStudyMode(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            >
              <option value="Học mới">Học mới</option>
              <option value="Ôn tập">Ôn tập</option>
              <option value="Thực hành Unity">Thực hành Unity</option>
              <option value="Sửa bài cũ">Sửa bài cũ</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6e6e73] mb-1">
              Chủ đề (chọn hoặc gõ)
            </label>
            <input
              list="prompt-topic-options"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Tự chọn theo điểm yếu..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-xs"
            />
            <datalist id="prompt-topic-options">
              {listTasks.map((t) => (
                <option key={t._id} value={t.title} />
              ))}
            </datalist>
          </div>
        </div>
      </div>

      {/* Quick Slash Commands */}
      <div className="mac-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1d1d1f] mr-1">
          <Terminal className="h-3.5 w-3.5 text-[#007aff]" />
          Lệnh nhanh trong lúc học:
        </span>
        {SLASH_COMMANDS.map((sc) => (
          <button
            key={sc.label}
            type="button"
            onClick={() => copyText(`cmd-${sc.label}`, sc.cmd)}
            title={sc.desc}
            className="ios-press flex items-center gap-1.5 rounded-full bg-[#f5f5f7] border border-black/[0.07] px-3 py-1 text-xs hover:border-[#007aff]"
          >
            <span className="font-mono font-semibold text-[#007aff]">
              {sc.label}
            </span>
            <span className="text-[#6e6e73] hidden sm:inline">
              · {sc.desc}
            </span>
            {copiedKey === `cmd-${sc.label}` && (
              <Check className="h-3 w-3 text-[#34c759]" />
            )}
          </button>
        ))}
      </div>

      {/* Section 0: System Instructions */}
      <section className="mac-card rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#1d1d1f]">
              0. Prompt thiết lập (Dán vào Gem / System Instructions)
            </h2>
            {currentTemplate?.isDefault && (
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="ios-press flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
            title="Khôi phục bộ prompt mặc định mới nhất"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5856d6]" />
            Khôi phục mặc định
          </button>
        )}

        {editMode && (
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="mt-1 rounded-lg border border-black/10 bg-[#f5f5f7] px-2.5 py-1 text-xs font-semibold"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => copyText("sys", draftSystem)}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0066d6]"
          >
            {copiedKey === "sys" ? (
              <>
                <Check className="h-3.5 w-3.5" /> Đã copy
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Prompt thiết lập
              </>
            )}
          </button>
        </div>

        <textarea
          readOnly={!editMode}
          rows={editMode ? 16 : 10}
          value={draftSystem}
          onChange={(e) => setDraftSystem(e.target.value)}
          className={`w-full rounded-2xl border p-3.5 font-mono text-xs leading-relaxed focus:outline-none ${
            editMode
              ? "border-[#007aff] bg-white"
              : "border-black/[0.07] bg-[#f5f5f7]"
          }`}
        />
      </section>

      {/* Section 1 & 2 Side by Side on Desktop */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Section 1: Start Session Prompt */}
        <section className="mac-card rounded-3xl p-5 space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1d1d1f]">
                1. Prompt Bắt đầu buổi học
              </h2>
              <p className="text-[11px] text-[#6e6e73]">
                Đã tự điền ngày, thời gian, chế độ và full tiến độ + nhật ký của List
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText("start", renderedStartPrompt)}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0066d6]"
            >
              {copiedKey === "start" ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Đã copy
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> Copy Prompt Bắt đầu
                </>
              )}
            </button>
          </div>

          <textarea
            readOnly={!editMode}
            rows={15}
            value={editMode ? draftStart : renderedStartPrompt}
            onChange={(e) => setDraftStart(e.target.value)}
            className={`w-full flex-1 rounded-2xl border p-3.5 font-mono text-xs leading-relaxed focus:outline-none ${
              editMode
                ? "border-[#007aff] bg-white"
                : "border-black/[0.07] bg-[#f5f5f7]"
            }`}
          />
          {currentTemplate?.isDefault && (
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="ios-press flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
            title="Khôi phục bộ prompt mặc định mới nhất"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5856d6]" />
            Khôi phục mặc định
          </button>
        )}

        {editMode && (
            <p className="text-[11px] text-[#86868b]">
              Biến hỗ trợ: <code>{"{{DATE}}"}</code>,{" "}
              <code>{"{{MINUTES}}"}</code>, <code>{"{{MODE}}"}</code>,{" "}
              <code>{"{{TOPIC}}"}</code>, <code>{"{{PROGRESS_DATA}}"}</code>
            </p>
          )}
        </section>

        {/* Section 2: End Session Prompt */}
        <section className="mac-card rounded-3xl p-5 space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1d1d1f]">
                2. Prompt cập nhật tiến độ
              </h2>
              {templateHasLegacyEnd && (
                <p className="mt-1 flex items-center gap-1.5 rounded-lg bg-[#ff9500]/12 px-2.5 py-1 text-[11px] text-[#9a5700]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Mẫu prompt đã tùy chỉnh này còn chứa /end hoặc thiếu kind: &quot;progress&quot;. Bấm &quot;Đặt lại mặc định&quot; nếu muốn dùng mẫu chuẩn mới.
                </p>
              )}
              <p className="text-[11px] text-[#6e6e73]">
                Chọn kiểu xuất Step 3: JSON (cập nhật thẳng app) hoặc Tab/TSV
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-xl bg-black/[0.05] p-0.5">
                <button
                  type="button"
                  onClick={() => setStep3Format("json")}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                    step3Format === "json"
                      ? "bg-white text-[#1d1d1f] shadow-xs"
                      : "text-[#6e6e73]"
                  }`}
                >
                  JSON App
                </button>
                <button
                  type="button"
                  onClick={() => setStep3Format("tsv")}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                    step3Format === "tsv"
                      ? "bg-white text-[#1d1d1f] shadow-xs"
                      : "text-[#6e6e73]"
                  }`}
                >
                  Tab / Sheet
                </button>
              </div>
              <button
                type="button"
                onClick={() => copyText("end", renderedEndPrompt)}
                className="ios-press flex items-center gap-1.5 rounded-xl bg-[#5856d6] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4745b8]"
              >
                {copiedKey === "end" ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Đã copy
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy Prompt Kết thúc
                  </>
                )}
              </button>
            </div>
          </div>

          <textarea
            readOnly={!editMode}
            rows={15}
            value={editMode ? draftEnd : renderedEndPrompt}
            onChange={(e) => setDraftEnd(e.target.value)}
            className={`w-full flex-1 rounded-2xl border p-3.5 font-mono text-xs leading-relaxed focus:outline-none ${
              editMode
                ? "border-[#007aff] bg-white"
                : "border-black/[0.07] bg-[#f5f5f7]"
            }`}
          />
          {currentTemplate?.isDefault && (
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="ios-press flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7] disabled:opacity-50"
            title="Khôi phục bộ prompt mặc định mới nhất"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5856d6]" />
            Khôi phục mặc định
          </button>
        )}

        {editMode && (
            <p className="text-[11px] text-[#86868b]">
              Biến hỗ trợ: <code>{"{{STEP3_FORMAT}}"}</code>
            </p>
          )}
        </section>
      </div>

      {/* Create New Template Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
          <div className="w-full max-w-md mac-card rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#1d1d1f]">
                Tạo bộ Prompt mới
              </h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Tên bộ Prompt
                </label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ví dụ: IELTS Speaking Mentor, Đọc sách..."
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2 text-sm"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Lĩnh vực
                </label>
                <select
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm"
                >
                  <option value="programming">Lập trình</option>
                  <option value="english">Tiếng Anh</option>
                  <option value="reading">Đọc sách</option>
                  <option value="general">Tổng quát</option>
                </select>
              </div>
              <p className="text-[11px] text-[#86868b]">
                Bộ mới sẽ sao chép khung từ bộ hiện tại để bạn chỉnh sửa nhanh theo môn học mới.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-xl px-4 py-2 text-sm text-[#6e6e73]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white"
                >
                  Tạo bộ Prompt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAiUpdate && selectedListId && (
        <AiProgressUpdateModal
          listId={selectedListId}
          onClose={() => setShowAiUpdate(false)}
          onApplied={() => loadListContext(selectedListId)}
        />
      )}
    </div>
  );
}
