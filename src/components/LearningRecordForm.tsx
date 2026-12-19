"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Code2, HelpCircle, Plus, Trash2, X } from "lucide-react";
import type {
  LearningExerciseDTO,
  LearningQuestionDTO,
  LearningSessionDTO,
  MasteryLevelDTO,
} from "@/types/tracker";

export function LearningRecordForm({
  taskId,
  taskTitle,
  currentMastery,
  workspaceId,
  masteryLevels,
  initialSessionId,
  onClose,
  onSaved,
}: {
  taskId: string;
  taskTitle: string;
  currentMastery: number;
  workspaceId: string;
  masteryLevels: MasteryLevelDTO[];
  initialSessionId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [sessions, setSessions] = useState<LearningSessionDTO[]>([]);
  const [sessionId, setSessionId] = useState(initialSessionId || "");
  const [createNewSession, setCreateNewSession] = useState(!initialSessionId);
  const [newSessionTitle, setNewSessionTitle] = useState(
    `Buổi học ${taskTitle} (${today})`
  );
  const [newSessionDate, setNewSessionDate] = useState(today);

  const [activities, setActivities] = useState("");
  const [results, setResults] = useState("");
  const [mistakes, setMistakes] = useState("");
  const [reviewPoints, setReviewPoints] = useState("");
  const [assessment, setAssessment] = useState("");
  const [assistanceLevel, setAssistanceLevel] = useState<
    "none" | "hint" | "guided" | "solution" | "unknown"
  >("hint");
  const [masteryAfter, setMasteryAfter] = useState(currentMastery);
  const [masteryEvidence, setMasteryEvidence] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");

  const [exercises, setExercises] = useState<LearningExerciseDTO[]>([]);
  const [questions, setQuestions] = useState<LearningQuestionDTO[]>([]);

  const [masteryWarning, setMasteryWarning] = useState<string | null>(null);
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [masteryOverrideReason, setMasteryOverrideReason] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/learning-sessions")
      .then((r) => r.json())
      .then((d) => {
        const list = (d.sessions || []) as LearningSessionDTO[];
        setSessions(list);
        if (!initialSessionId && list.length > 0) {
          setSessionId(list[0]._id);
        }
      })
      .catch(() => {});
  }, [initialSessionId]);

  function addExercise() {
    setExercises((prev) => [
      ...prev,
      {
        title: "",
        description: "",
        code: "",
        codeUrl: "",
        result: "",
        score: null,
        executionVerified: false,
      },
    ]);
  }

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        question: "",
        userAnswer: "",
        expectedAnswer: "",
        result: "",
        feedback: "",
      },
    ]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      let resolvedSessionId = sessionId;

      if (createNewSession || !resolvedSessionId) {
        const sRes = await fetch("/api/learning-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            title: newSessionTitle.trim() || `Buổi học ${today}`,
            sessionDate: newSessionDate,
          }),
        });
        const sData = await sRes.json();
        if (!sRes.ok) {
          setError(sData.error || "Không thể tạo buổi học");
          return;
        }
        resolvedSessionId = sData.session._id;
        setSessionId(resolvedSessionId);
        setCreateNewSession(false);
      }

      const cleanExercises = exercises.filter((ex) => ex.title.trim());
      const cleanQuestions = questions.filter((q) => q.question.trim());

      const res = await fetch("/api/learning-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: resolvedSessionId,
          taskId,
          activities,
          results,
          mistakes,
          reviewPoints,
          assessment,
          masteryBefore: currentMastery,
          masteryAfter,
          masteryEvidence,
          assistanceLevel,
          nextReviewDate: nextReviewDate || null,
          confirmOverride,
          masteryOverrideReason: confirmOverride
            ? masteryOverrideReason
            : undefined,
          exercises: cleanExercises,
          questions: cleanQuestions,
        }),
      });
      const data = await res.json();

      if (res.status === 422) {
        setMasteryWarning(
          data.error ||
            "Chưa đủ 2 buổi thực hành độc lập khác ngày không dùng gợi ý."
        );
        return;
      }

      if (!res.ok) {
        setError(data.error || "Không thể lưu ghi nhận học tập");
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl mac-card rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between border-b border-black/[0.06] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[#1d1d1f]">
              Ghi nhận buổi học
            </h3>
            <p className="text-xs text-[#86868b]">{taskTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868b] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Session selection */}
          {!initialSessionId && (
            <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1d1d1f]">
                  Buổi học (Learning Session)
                </span>
                {sessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCreateNewSession((v) => !v)}
                    className="text-xs font-medium text-[#007aff] hover:underline"
                  >
                    {createNewSession
                      ? "Chọn buổi học đã có"
                      : "+ Tạo buổi học mới"}
                  </button>
                )}
              </div>

              {createNewSession || sessions.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={newSessionTitle}
                    onChange={(e) => setNewSessionTitle(e.target.value)}
                    placeholder="Tên buổi học..."
                    className="sm:col-span-2 rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="date"
                    value={newSessionDate}
                    onChange={(e) => setNewSessionDate(e.target.value)}
                    className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
                    required
                  />
                </div>
              ) : (
                <select
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
                >
                  {sessions.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.sessionDate} — {s.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Core study fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Đã làm gì?
              </label>
              <textarea
                rows={2}
                value={activities}
                onChange={(e) => setActivities(e.target.value)}
                placeholder="Viết SumTo qua 3 phiên bản, ôn lý thuyết..."
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Kết quả đạt được
              </label>
              <textarea
                rows={2}
                value={results}
                onChange={(e) => setResults(e.target.value)}
                placeholder="Hiểu return, tham số, tự chạy được bài..."
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Lỗi sai hay mắc
              </label>
              <textarea
                rows={2}
                value={mistakes}
                onChange={(e) => setMistakes(e.target.value)}
                placeholder="Nhầm pass by value, quên từ khóa out..."
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Điểm cần ôn tiếp
              </label>
              <textarea
                rows={2}
                value={reviewPoints}
                onChange={(e) => setReviewPoints(e.target.value)}
                placeholder="ref, out, params và truyền tham số..."
                className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6e6e73] mb-1">
              Đánh giá chi tiết
            </label>
            <textarea
              rows={2}
              value={assessment}
              onChange={(e) => setAssessment(e.target.value)}
              placeholder="Giữ nguyên mức 1 hay nâng mức? Lý do..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2 text-sm focus:bg-white focus:border-[#007aff] focus:outline-none"
            />
          </div>

          {/* Assistance, Mastery & Next Review */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[#f5f5f7] p-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Mức độ dùng gợi ý
              </label>
              <select
                value={assistanceLevel}
                onChange={(e) =>
                  setAssistanceLevel(
                    e.target.value as typeof assistanceLevel
                  )
                }
                className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-2 text-xs"
              >
                <option value="none">Độc lập hoàn toàn (none)</option>
                <option value="hint">Có gợi ý nhẹ (hint)</option>
                <option value="guided">Được hướng dẫn (guided)</option>
                <option value="solution">Xem bài giải (solution)</option>
                <option value="unknown">Chưa rõ (unknown)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Mức thành thạo sau buổi
              </label>
              <select
                value={masteryAfter}
                onChange={(e) => {
                  setMasteryAfter(Number(e.target.value));
                  setMasteryWarning(null);
                }}
                className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-2 text-xs"
              >
                {(masteryLevels.length > 0
                  ? masteryLevels
                  : [0, 1, 2, 3, 4].map((l) => ({
                      level: l,
                      name: `Mức ${l}`,
                    }))
                ).map((ml) => (
                  <option key={ml.level} value={ml.level}>
                    {ml.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                Ngày ôn tiếp theo
              </label>
              <input
                type="date"
                value={nextReviewDate}
                onChange={(e) => setNextReviewDate(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <input
                value={masteryEvidence}
                onChange={(e) => setMasteryEvidence(e.target.value)}
                placeholder="Bằng chứng thành thạo (tên bài tự code, kết quả test...)"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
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
                Tôi vẫn muốn ghi đè nâng mức và lưu lý do
              </label>
              {confirmOverride && (
                <input
                  value={masteryOverrideReason}
                  onChange={(e) => setMasteryOverrideReason(e.target.value)}
                  placeholder="Nhập lý do ghi đè bắt buộc..."
                  className="w-full rounded-xl border border-[#ff9500]/40 bg-white px-3 py-1.5 text-xs"
                  required
                />
              )}
            </div>
          )}

          {/* Exercises & Code */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1d1d1f]">
                <Code2 className="h-3.5 w-3.5 text-[#007aff]" />
                Bài tập &amp; Code ({exercises.length})
              </span>
              <button
                type="button"
                onClick={addExercise}
                className="text-xs font-medium text-[#007aff] hover:underline flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm bài tập
              </button>
            </div>
            {exercises.map((ex, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-black/[0.07] bg-[#f5f5f7] p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={ex.title}
                    onChange={(e) =>
                      setExercises((p) =>
                        p.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Tên bài tập (vd: SumTo, TakeDamageRef)..."
                    className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={ex.score ?? ""}
                    onChange={(e) =>
                      setExercises((p) =>
                        p.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                score: e.target.value
                                  ? Number(e.target.value)
                                  : null,
                              }
                            : item
                        )
                      )
                    }
                    placeholder="Điểm"
                    className="w-20 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExercises((p) => p.filter((_, i) => i !== idx))
                    }
                    className="text-[#86868b] hover:text-[#ff3b30]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={ex.code}
                  onChange={(e) =>
                    setExercises((p) =>
                      p.map((item, i) =>
                        i === idx ? { ...item, code: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Dán đoạn code đã viết..."
                  className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 font-mono text-xs"
                />
                <input
                  value={ex.result}
                  onChange={(e) =>
                    setExercises((p) =>
                      p.map((item, i) =>
                        i === idx ? { ...item, result: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Kết quả chạy / nhận xét..."
                  className="w-full rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Q&A */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1d1d1f]">
                <HelpCircle className="h-3.5 w-3.5 text-[#5856d6]" />
                Câu hỏi vấn đáp ({questions.length})
              </span>
              <button
                type="button"
                onClick={addQuestion}
                className="text-xs font-medium text-[#007aff] hover:underline flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm câu hỏi
              </button>
            </div>
            {questions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-black/[0.07] bg-[#f5f5f7] p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={q.question}
                    onChange={(e) =>
                      setQuestions((p) =>
                        p.map((item, i) =>
                          i === idx
                            ? { ...item, question: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Câu hỏi kiểm tra..."
                    className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((p) => p.filter((_, i) => i !== idx))
                    }
                    className="text-[#86868b] hover:text-[#ff3b30]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={q.userAnswer}
                    onChange={(e) =>
                      setQuestions((p) =>
                        p.map((item, i) =>
                          i === idx
                            ? { ...item, userAnswer: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Câu trả lời của bạn..."
                    className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    value={q.feedback}
                    onChange={(e) =>
                      setQuestions((p) =>
                        p.map((item, i) =>
                          i === idx
                            ? { ...item, feedback: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Nhận xét / đáp án chuẩn..."
                    className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          {error && (
            <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs text-[#ff3b30]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.06]">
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
              className="ios-press rounded-xl bg-[#007aff] px-5 py-2 text-sm font-medium text-white hover:bg-[#0066d6] disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Lưu buổi học"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
