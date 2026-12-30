"use client";

import { HelpTip } from "./HelpTip";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Check,
  Clock,
  Code2,
  Copy,
  HelpCircle,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import type {
  LearningRecordDTO,
  LearningSessionDTO,
  ListDTO,
  MasteryLevelDTO,
  TaskDTO,
  WorkspaceDTO,
} from "@/types/tracker";

const SessionModal = dynamic(() => import("./SessionModal").then((m) => m.SessionModal), { loading: LoadingPanel });
const LearningRecordForm = dynamic(() => import("./LearningRecordForm").then((m) => m.LearningRecordForm), { loading: LoadingPanel });

interface SessionDetailDTO extends LearningSessionDTO {
  records: LearningRecordDTO[];
}

interface FeedRecordDTO extends LearningRecordDTO {
  workspace?: { _id: string; name: string; color: string } | null;
  list?: { _id: string; name: string } | null;
}

const ASSISTANCE_LABELS: Record<string, string> = {
  none: "Độc lập",
  hint: "Có gợi ý",
  guided: "Được hướng dẫn",
  solution: "Xem lời giải",
  unknown: "Chưa rõ",
};

const RISK_BADGES: Record<string, { label: string; cls: string }> = {
  low: { label: "Nguy cơ quên: Thấp", cls: "bg-[#34c759]/12 text-[#248a3d]" },
  medium: {
    label: "Nguy cơ quên: Trung bình",
    cls: "bg-[#ff9500]/12 text-[#b25e00]",
  },
  high: { label: "Nguy cơ quên: Cao", cls: "bg-[#ff3b30]/12 text-[#ff3b30]" },
};

export function SessionsView({
  workspaces,
  lists,
  masteryLevels,
}: {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
}) {
  const [viewMode, setViewMode] = useState<"sessions" | "history">("sessions");
  const [wsFilter, setWsFilter] = useState<string>("");
  const [listFilter, setListFilter] = useState<string>("");
  const [taskFilter, setTaskFilter] = useState<string>("");
  const [riskFilter, setRiskFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [query, setQuery] = useState("");
  useEffect(() => {
    const timeout = setTimeout(() => setQuery(searchQuery.trim()), 250);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const [sessions, setSessions] = useState<LearningSessionDTO[]>([]);
  const [feedRecords, setFeedRecords] = useState<FeedRecordDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SessionDetailDTO | null>(null);
  const [allTasks, setAllTasks] = useState<TaskDTO[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [addRecordTaskId, setAddRecordTaskId] = useState<string>("");
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [copiedJournal, setCopiedJournal] = useState(false);
  const [copiedSessionId, setCopiedSessionId] = useState<string | null>(null);

  const activeWorkspaces = workspaces.filter((w) => !w.isArchived);
  const filteredLists = lists.filter(
    (l) =>
      !l.isArchived &&
      l.defaultView !== "daily" &&
      (!wsFilter || l.workspaceId === wsFilter)
  );
  const filteredTasks = allTasks.filter(
    (t) =>
      (!wsFilter || t.workspaceId === wsFilter) &&
      (!listFilter || t.listId === listFilter)
  );

  const loadData = useCallback(async () => {
    const params = new URLSearchParams();
    if (wsFilter) params.set("workspaceId", wsFilter);
    if (listFilter) params.set("listId", listFilter);
    if (taskFilter) params.set("taskId", taskFilter);
    if (riskFilter) params.set("forgettingRisk", riskFilter);
    if (query) params.set("q", query);
    const qs = params.toString() ? `?${params.toString()}` : "";

    const [sRes, rRes] = await Promise.all([
      fetch(`/api/learning-sessions${qs}`),
      fetch(`/api/learning-records${qs}`),
    ]);

    if (sRes.ok) {
      const d = await sRes.json();
      const list = (d.sessions || []) as LearningSessionDTO[];
      setSessions(list);
      setSelectedId((prev) => {
        if (list.length === 0) {
          setDetail(null);
          return null;
        }
        return prev && list.some((s) => s._id === prev) ? prev : list[0]._id;
      });
    }

    if (rRes.ok) {
      const rd = await rRes.json();
      setFeedRecords(rd.records || []);
    }

  }, [wsFilter, listFilter, taskFilter, riskFilter, query]);

  const loadTasks = useCallback(async () => {
    const tRes = await fetch("/api/tasks?taskType=main&compact=true");
    if (tRes.ok) {
      const td = await tRes.json();
      const taskItems = (td.tasks || []) as TaskDTO[];
      setAllTasks(taskItems);
      if (taskItems.length > 0) {
        setAddRecordTaskId((prev) => prev || taskItems[0]._id);
      }
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/learning-sessions/${id}`);
    if (res.ok) {
      const d = await res.json();
      setDetail(d.session);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  function formatRecordLines(r: FeedRecordDTO): string[] {
    const out: string[] = [];
    const loc =
      r.workspace?.name || r.list?.name
        ? ` (${[r.workspace?.name, r.list?.name].filter(Boolean).join(" / ")})`
        : "";
    out.push(`### Chủ đề: ${r.task?.title || "Task"}${loc}`);
    out.push(
      `- Thành thạo: Mức ${r.masteryBefore} → Mức ${r.masteryAfter} | Hỗ trợ: ${ASSISTANCE_LABELS[r.assistanceLevel] || r.assistanceLevel}`
    );
    if (r.activities) out.push(`- Đã làm: ${r.activities}`);
    if (r.results) out.push(`- Kết quả: ${r.results}`);
    if (r.mistakes) out.push(`- Lỗi hay mắc: ${r.mistakes}`);
    if (r.assessment) out.push(`- Đánh giá chi tiết: ${r.assessment}`);
    if (r.reviewPoints) out.push(`- Điểm cần ôn tiếp: ${r.reviewPoints}`);
    if (r.nextReviewDate) out.push(`- Ngày ôn tiếp theo: ${r.nextReviewDate}`);
    if (r.exercises && r.exercises.length > 0) {
      out.push(`- Bài tập thực hành (${r.exercises.length}):`);
      for (const ex of r.exercises) {
        out.push(
          `  * ${ex.title}${ex.result ? ` [${ex.result}]` : ""}${ex.score !== null && ex.score !== undefined ? ` (${ex.score}đ)` : ""}`
        );
        if (ex.description) out.push(`    Mô tả: ${ex.description}`);
        if (ex.codeUrl) out.push(`    Link: ${ex.codeUrl}`);
        if (ex.code) out.push(`    Code:\n\`\`\`\n${ex.code}\n\`\`\``);
      }
    }
    if (r.questions && r.questions.length > 0) {
      out.push(`- Câu hỏi kiểm tra (${r.questions.length}):`);
      for (const q of r.questions) {
        out.push(`  * Hỏi: ${q.question}${q.result ? ` [${q.result}]` : ""}`);
        if (q.userAnswer) out.push(`    Trả lời: ${q.userAnswer}`);
        if (q.expectedAnswer) out.push(`    Đáp án chuẩn: ${q.expectedAnswer}`);
        if (q.feedback) out.push(`    Nhận xét: ${q.feedback}`);
      }
    }
    return out;
  }

  function formatSessionLines(
    s: LearningSessionDTO,
    sessionRecords: FeedRecordDTO[]
  ): string[] {
    const out: string[] = [];
    const ws = s.workspaceId ? wsMap.get(s.workspaceId) : null;
    out.push(
      `## [${s.sessionDate}] ${s.title}${ws ? ` (${ws.name})` : ""}`
    );
    const meta: string[] = [];
    if (s.durationMinutes) meta.push(`Thời lượng: ${s.durationMinutes} phút`);
    if (s.effortScore !== null && s.effortScore !== undefined)
      meta.push(`Nỗ lực: ${s.effortScore}/10`);
    if (s.resultScore !== null && s.resultScore !== undefined)
      meta.push(`Kết quả: ${s.resultScore}/10`);
    if (s.forgettingRisk) meta.push(`Nguy cơ quên: ${s.forgettingRisk}`);
    if (meta.length > 0) out.push(`- Chỉ số: ${meta.join(" | ")}`);
    if (s.summary) out.push(`- Tóm tắt: ${s.summary}`);
    if (s.strengths) out.push(`- Điểm mạnh: ${s.strengths}`);
    if (s.weaknesses) out.push(`- Điểm yếu: ${s.weaknesses}`);
    if (s.forgettingReason) out.push(`- Lý do nguy cơ quên: ${s.forgettingReason}`);
    if (s.homework) out.push(`- Bài về nhà: ${s.homework}`);
    if (s.nextSessionPlan) out.push(`- Kế hoạch buổi sau: ${s.nextSessionPlan}`);
    if (s.commitMessage) out.push(`- Git commit gợi ý: ${s.commitMessage}`);
    if (s.auditNotes) out.push(`- Tự kiểm toán AI: ${s.auditNotes}`);
    if (sessionRecords.length > 0) {
      out.push("");
      for (const r of sessionRecords) {
        out.push(...formatRecordLines(r));
        out.push("");
      }
    } else {
      out.push("");
    }
    return out;
  }

  async function copyFilteredJournalForAi() {
    const wsLabel = wsFilter
      ? activeWorkspaces.find((w) => w._id === wsFilter)?.name || "Workspace"
      : "Tất cả lĩnh vực";
    const listLabel = listFilter
      ? lists.find((l) => l._id === listFilter)?.name || listFilter
      : "Tất cả List";
    const taskLabel = taskFilter
      ? allTasks.find((t) => t._id === taskFilter)?.title || taskFilter
      : "Tất cả Task / Chủ đề";
    const riskLabel = riskFilter || "Mọi nguy cơ quên";

    const lines: string[] = [
      `# NHẬT KÝ HỌC TẬP ĐẦY ĐỦ (${wsLabel})`,
      `Bộ lọc: Lĩnh vực=${wsLabel} | List=${listLabel} | Chủ đề=${taskLabel} | Nguy cơ=${riskLabel}${searchQuery.trim() ? ` | Từ khóa="${searchQuery.trim()}"` : ""}`,
      `Tổng số buổi học khớp lọc: ${sessions.length} | Tổng số bản ghi chủ đề: ${feedRecords.length}`,
      "",
    ];

    const recordsBySession = new Map<string, FeedRecordDTO[]>();
    for (const r of feedRecords) {
      const sid = String(r.sessionId);
      const arr = recordsBySession.get(sid) || [];
      arr.push(r);
      recordsBySession.set(sid, arr);
    }

    const includedSessionIds = new Set<string>();
    for (const s of sessions) {
      includedSessionIds.add(s._id);
      lines.push(...formatSessionLines(s, recordsBySession.get(s._id) || []));
    }

    const leftoverRecords = feedRecords.filter(
      (r) => !includedSessionIds.has(String(r.sessionId))
    );
    if (leftoverRecords.length > 0) {
      lines.push("## Các bản ghi chủ đề bổ sung");
      lines.push("");
      for (const r of leftoverRecords) {
        lines.push(...formatRecordLines(r));
        lines.push("");
      }
    }

    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedJournal(true);
    setTimeout(() => setCopiedJournal(false), 2000);
  }

  async function copySingleSessionForAi(
    sessionId: string,
    e: React.MouseEvent
  ) {
    e.stopPropagation();
    let target: SessionDetailDTO | null =
      detail && detail._id === sessionId ? detail : null;
    if (!target) {
      const res = await fetch(`/api/learning-sessions/${sessionId}`);
      if (res.ok) {
        const d = await res.json();
        target = d.session as SessionDetailDTO;
      }
    }
    if (!target) return;

    const text = [
      `# CHI TIẾT BUỔI HỌC`,
      "",
      ...formatSessionLines(target, target.records || []),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedSessionId(sessionId);
    setTimeout(() => {
      setCopiedSessionId((prev) => (prev === sessionId ? null : prev));
    }, 2000);
  }

  const selectedTask = allTasks.find((t) => t._id === addRecordTaskId);
  const wsMap = new Map(activeWorkspaces.map((w) => [w._id, w]));

  return (
    <div className="space-y-5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            Nhật ký &amp; Lịch sử học tập
            <HelpTip label="Nhật ký học tập">Chọn Thêm buổi học để ghi lại thời gian và kết quả chung. Mở buổi học, chọn một chủ đề rồi nhấn Ghi chủ đề để lưu bài tập, lỗi sai và mức hỗ trợ.</HelpTip>
          </h1>
          <p className="text-sm text-[#6e6e73] mt-0.5">
            Theo dõi buổi học, lỗi hay mắc và phân loại rõ ràng theo từng lĩnh vực (Lập trình, Tiếng Anh, Đọc sách...)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-black/[0.05] p-1">
            <button
              type="button"
              onClick={() => setViewMode("sessions")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                viewMode === "sessions"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Theo Buổi học ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("history")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                viewMode === "history"
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73]"
              }`}
            >
              Lịch sử &amp; Lỗi sai ({feedRecords.length})
            </button>
          </div>

          <button
            type="button"
            onClick={copyFilteredJournalForAi}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            {copiedJournal ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#34c759]" /> Đã copy nhật ký
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#5856d6]" /> Copy nhật ký cho AI
              </>
            )}
          </button>

          <button
            onClick={() => setShowCreate(true)}
            className="ios-press flex items-center gap-1.5 rounded-2xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#0066d6]"
          >
            <Plus className="h-4 w-4" />
            Thêm buổi học
          </button>
        </div>
      </div>

      {/* Domain & Task Filter Bar */}
      <div className="mac-card rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b] mr-1">
            Lĩnh vực:
          </span>
          <button
            type="button"
            onClick={() => {
              setWsFilter("");
              setListFilter("");
              setTaskFilter("");
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              wsFilter === ""
                ? "bg-[#007aff] text-white"
                : "bg-[#f5f5f7] text-[#48484a] hover:bg-black/[0.07]"
            }`}
          >
            Tất cả
          </button>
          {activeWorkspaces
            .filter((w) => w.slug !== "daily")
            .map((ws) => (
              <button
                key={ws._id}
                type="button"
                onClick={() => {
                  setWsFilter(ws._id);
                  setListFilter("");
                  setTaskFilter("");
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  wsFilter === ws._id
                    ? "bg-[#007aff] text-white"
                    : "bg-[#f5f5f7] text-[#48484a] hover:bg-black/[0.07]"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: wsFilter === ws._id ? "#ffffff" : ws.color,
                  }}
                />
                {ws.name}
              </button>
            ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={listFilter}
            onChange={(e) => {
              setListFilter(e.target.value);
              setTaskFilter("");
            }}
            className="rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3 py-1.5 text-xs"
          >
            <option value="">Tất cả List</option>
            {filteredLists.map((l) => (
              <option key={l._id} value={l._id}>
                {l.name}
              </option>
            ))}
          </select>

          <select
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value)}
            className="rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3 py-1.5 text-xs"
          >
            <option value="">Tất cả Task / Chủ đề</option>
            {filteredTasks.map((t) => (
              <option key={t._id} value={t._id}>
                {t.title}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3 py-1.5 text-xs"
          >
            <option value="">Mọi nguy cơ quên</option>
            <option value="high">Nguy cơ quên: Cao</option>
            <option value="medium">Nguy cơ quên: Trung bình</option>
            <option value="low">Nguy cơ quên: Thấp</option>
          </select>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#86868b] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm lỗi sai, từ khóa..."
              className="w-full rounded-xl border border-black/[0.08] bg-[#f5f5f7] pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Mode 1: By Learning Session */}
      {viewMode === "sessions" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-2.5">
            {sessions.map((s) => {
              const active = s._id === selectedId;
              const ws = s.workspaceId ? wsMap.get(s.workspaceId) : null;
              const isCopied = copiedSessionId === s._id;
              return (
                <div
                  key={s._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(s._id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(s._id);
                    }
                  }}
                  className={`w-full text-left rounded-2xl p-4 transition border cursor-pointer ${
                    active
                      ? "bg-white border-[#007aff] shadow-sm"
                      : "bg-white/85 dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] hover:bg-white dark:hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007aff]">
                      <Calendar className="h-3 w-3" />
                      {s.sessionDate}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {ws && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${ws.color}18`,
                            color: ws.color,
                          }}
                        >
                          {ws.name}
                        </span>
                      )}
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] text-[#6e6e73]">
                        {s.recordCount ?? 0} chủ đề
                      </span>
                      <button
                        type="button"
                        onClick={(e) => copySingleSessionForAi(s._id, e)}
                        title="Copy riêng buổi học này cho AI"
                        className="ios-press inline-flex items-center gap-1 rounded-lg border border-black/[0.08] bg-[#f5f5f7] px-2 py-0.5 text-[10px] font-medium text-[#1d1d1f] hover:bg-black/[0.07]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-[#34c759]" />
                            Đã copy
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 text-[#5856d6]" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-[#1d1d1f] line-clamp-1">
                    {s.title}
                  </p>
                  {s.summary && (
                    <p className="text-xs text-[#6e6e73] line-clamp-2 mt-1">
                      {s.summary}
                    </p>
                  )}
                </div>
              );
            })}

            {sessions.length === 0 && (
              <div className="mac-card rounded-2xl p-6 text-center text-xs text-[#86868b]">
                Không có buổi học nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            {detail ? (
              <div className="mac-card rounded-3xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.06] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#86868b]">
                      <span>{detail.sessionDate}</span>
                      {detail.durationMinutes && (
                        <span className="flex items-center gap-1">
                          · <Clock className="h-3 w-3" /> {detail.durationMinutes} phút
                        </span>
                      )}
                      {detail.workspaceId && wsMap.get(detail.workspaceId) && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${wsMap.get(detail.workspaceId)!.color}18`,
                            color: wsMap.get(detail.workspaceId)!.color,
                          }}
                        >
                          {wsMap.get(detail.workspaceId)!.name}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-[#1d1d1f] mt-1">
                      {detail.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {detail.effortScore !== null && (
                      <span className="rounded-full bg-[#007aff]/10 px-2.5 py-1 text-xs font-medium text-[#007aff]">
                        Nỗ lực: {detail.effortScore}/10
                      </span>
                    )}
                    {detail.resultScore !== null && (
                      <span className="rounded-full bg-[#34c759]/12 px-2.5 py-1 text-xs font-medium text-[#248a3d]">
                        Kết quả: {detail.resultScore}/10
                      </span>
                    )}
                    {RISK_BADGES[detail.forgettingRisk] && (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${RISK_BADGES[detail.forgettingRisk].cls}`}
                      >
                        {RISK_BADGES[detail.forgettingRisk].label}
                      </span>
                    )}
                  </div>
                </div>

                {(detail.summary ||
                  detail.strengths ||
                  detail.weaknesses ||
                  detail.forgettingReason ||
                  detail.homework ||
                  detail.nextSessionPlan) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#f5f5f7] p-4 text-xs">
                    {detail.summary && (
                      <div className="sm:col-span-2">
                        <p className="font-semibold text-[#6e6e73]">Tóm tắt</p>
                        <p className="text-[#1d1d1f] mt-0.5">{detail.summary}</p>
                      </div>
                    )}
                    {detail.strengths && (
                      <div>
                        <p className="font-semibold text-[#248a3d]">Điểm mạnh</p>
                        <p className="text-[#1d1d1f] mt-0.5">{detail.strengths}</p>
                      </div>
                    )}
                    {detail.weaknesses && (
                      <div>
                        <p className="font-semibold text-[#ff3b30]">Điểm yếu</p>
                        <p className="text-[#1d1d1f] mt-0.5">{detail.weaknesses}</p>
                      </div>
                    )}
                    {detail.forgettingReason && (
                      <div className="sm:col-span-2">
                        <p className="font-semibold text-[#b25e00]">
                          Lý do nguy cơ quên
                        </p>
                        <p className="text-[#1d1d1f] mt-0.5">
                          {detail.forgettingReason}
                        </p>
                      </div>
                    )}
                    {detail.homework && (
                      <div>
                        <p className="font-semibold text-[#6e6e73]">Bài về nhà</p>
                        <p className="text-[#1d1d1f] mt-0.5">{detail.homework}</p>
                      </div>
                    )}
                    {detail.nextSessionPlan && (
                      <div>
                        <p className="font-semibold text-[#6e6e73]">
                          Kế hoạch buổi sau
                        </p>
                        <p className="text-[#1d1d1f] mt-0.5">
                          {detail.nextSessionPlan}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <h3 className="text-sm font-semibold text-[#1d1d1f] flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#007aff]" />
                    Chủ đề đã học trong buổi ({detail.records?.length || 0})
                  </h3>
                  {filteredTasks.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        value={addRecordTaskId}
                        onChange={(e) => setAddRecordTaskId(e.target.value)}
                        className="rounded-xl border border-black/10 bg-[#f5f5f7] px-2.5 py-1.5 text-xs max-w-[210px]"
                      >
                        {filteredTasks.map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => setShowRecordForm(true)}
                        className="ios-press flex items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0066d6]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Ghi chủ đề
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {(detail.records || []).map((rec) => (
                    <RecordCard key={rec._id} rec={rec} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="mac-card rounded-3xl p-10 text-center text-sm text-[#86868b]">
                Chọn một buổi học bên trái hoặc tạo buổi học mới.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Chronological Study History & Mistakes Feed */}
      {viewMode === "history" && (
        <div className="space-y-3">
          {feedRecords.map((rec) => (
            <RecordCard key={rec._id} rec={rec} showHeaderMeta />
          ))}

          {feedRecords.length === 0 && (
            <div className="mac-card rounded-3xl p-10 text-center text-sm text-[#86868b]">
              Chưa có bản ghi lịch sử học tập nào khớp bộ lọc.
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <SessionModal
          workspaces={workspaces}
          onClose={() => setShowCreate(false)}
          onCreated={(newId) => {
            setSelectedId(newId);
            loadData();
          }}
        />
      )}

      {showRecordForm && detail && selectedTask && (
        <LearningRecordForm
          taskId={selectedTask._id}
          taskTitle={selectedTask.title}
          currentMastery={selectedTask.masteryLevel}
          workspaceId={selectedTask.workspaceId}
          masteryLevels={masteryLevels}
          initialSessionId={detail._id}
          onClose={() => setShowRecordForm(false)}
          onSaved={() => {
            loadDetail(detail._id);
            loadTasks();
            loadData();
          }}
        />
      )}
    </div>
  );
}

function RecordCard({
  rec,
  showHeaderMeta = false,
}: {
  rec: FeedRecordDTO;
  showHeaderMeta?: boolean;
}) {
  return (
    <div className="mac-card rounded-2xl p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] pb-2">
        <div className="flex flex-wrap items-center gap-2">
          {showHeaderMeta && rec.session?.sessionDate && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#007aff]">
              <Calendar className="h-3 w-3" />
              {rec.session.sessionDate}
            </span>
          )}
          {showHeaderMeta && rec.workspace && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: `${rec.workspace.color}18`,
                color: rec.workspace.color,
              }}
            >
              {rec.workspace.name}
              {rec.list ? ` / ${rec.list.name}` : ""}
            </span>
          )}
          {rec.task ? (
            <Link
              href={`/tasks/${rec.task._id}`}
              className="flex items-center gap-1.5 text-sm font-semibold text-[#1d1d1f] hover:text-[#007aff]"
            >
              <BookOpen className="h-4 w-4 text-[#007aff]" />
              {rec.task.title}
            </Link>
          ) : (
            <span className="text-sm font-semibold">Task</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] text-[#48484a]">
            {ASSISTANCE_LABELS[rec.assistanceLevel] || rec.assistanceLevel}
          </span>
          <span className="rounded-full bg-[#5856d6]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#5856d6]">
            Mức {rec.masteryBefore} → {rec.masteryAfter}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
        {rec.activities && (
          <div>
            <span className="font-semibold text-[#6e6e73]">Đã làm: </span>
            <span className="text-[#1d1d1f]">{rec.activities}</span>
          </div>
        )}
        {rec.results && (
          <div>
            <span className="font-semibold text-[#248a3d]">Kết quả: </span>
            <span className="text-[#1d1d1f]">{rec.results}</span>
          </div>
        )}
        {rec.mistakes && (
          <div>
            <span className="font-semibold text-[#ff3b30]">Lỗi sai: </span>
            <span className="text-[#1d1d1f]">{rec.mistakes}</span>
          </div>
        )}
        {rec.reviewPoints && (
          <div>
            <span className="font-semibold text-[#b25e00]">Cần ôn tiếp: </span>
            <span className="text-[#1d1d1f]">{rec.reviewPoints}</span>
          </div>
        )}
        {rec.assessment && (
          <div className="md:col-span-2">
            <span className="font-semibold text-[#5856d6]">Đánh giá: </span>
            <span className="text-[#1d1d1f]">{rec.assessment}</span>
          </div>
        )}
      </div>

      {rec.exercises && rec.exercises.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {rec.exercises.map((ex, i) => (
            <div key={ex._id || i} className="rounded-xl bg-[#f5f5f7] p-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between font-medium">
                <span className="flex items-center gap-1">
                  <Code2 className="h-3.5 w-3.5 text-[#007aff]" />
                  {ex.title}
                </span>
                {ex.score !== null && (
                  <span className="rounded-full bg-[#34c759]/15 px-2 py-0.5 text-[10px] text-[#248a3d]">
                    {ex.score} điểm
                  </span>
                )}
              </div>
              {ex.code && (
                <pre className="overflow-x-auto rounded-lg bg-[#1d1d1f] p-2 font-mono text-[11px] text-[#f5f5f7]">
                  {ex.code}
                </pre>
              )}
              {ex.result && <p className="text-[#48484a]">{ex.result}</p>}
            </div>
          ))}
        </div>
      )}

      {rec.questions && rec.questions.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {rec.questions.map((q, i) => (
            <div key={q._id || i} className="rounded-xl bg-[#f5f5f7] p-2.5 text-xs">
              <p className="font-medium flex items-center gap-1">
                <HelpCircle className="h-3.5 w-3.5 text-[#5856d6]" />
                {q.question}
              </p>
              {q.userAnswer && (
                <p className="text-[#48484a] mt-0.5">Trả lời: {q.userAnswer}</p>
              )}
              {q.feedback && (
                <p className="text-[#5856d6] mt-0.5">Nhận xét: {q.feedback}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
