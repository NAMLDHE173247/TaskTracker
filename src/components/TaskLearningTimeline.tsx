"use client";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";

import { useState } from "react";
import { Calendar, CheckCircle2, Code2, HelpCircle, Plus, ShieldCheck } from "lucide-react";
import type { LearningRecordDTO, MasteryLevelDTO } from "@/types/tracker";

const LearningRecordForm = dynamic(() => import("./LearningRecordForm").then((m) => m.LearningRecordForm), { loading: LoadingPanel });

const ASSISTANCE_LABELS: Record<string, string> = {
  none: "Độc lập (không gợi ý)",
  hint: "Có gợi ý nhẹ",
  guided: "Được hướng dẫn",
  solution: "Xem lời giải",
  unknown: "Chưa ghi nhận",
};

export function TaskLearningTimeline({
  taskId,
  taskTitle,
  workspaceId,
  currentMastery,
  masteryLevels,
  records,
  eligibility,
  onReload,
}: {
  taskId: string;
  taskTitle: string;
  workspaceId: string;
  currentMastery: number;
  masteryLevels: MasteryLevelDTO[];
  records: LearningRecordDTO[];
  eligibility: {
    eligible: boolean;
    independentSessionCount: number;
    distinctDates: string[];
  } | null;
  onReload: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#1d1d1f]">
            Lịch sử học tập ({records.length})
          </h3>
          {eligibility && (
            <p className="text-xs text-[#6e6e73] flex items-center gap-1 mt-0.5">
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  eligibility.eligible ? "text-[#34c759]" : "text-[#ff9500]"
                }`}
              />
              Thực hành độc lập khác ngày:{" "}
              <span className="font-semibold">
                {eligibility.independentSessionCount}/2 buổi
              </span>
              {eligibility.eligible
                ? " — Đủ điều kiện Mức 3+"
                : " — Cần thêm buổi không dùng gợi ý"}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="ios-press flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0066d6]"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm buổi học
        </button>
      </div>

      {records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/[0.12] bg-[#f5f5f7]/60 dark:bg-white/[0.04] p-6 text-center text-xs text-[#86868b]">
          Chưa có buổi học nào được ghi nhận cho chủ đề này. Bấm &ldquo;+ Thêm buổi học&rdquo; để bắt đầu lưu lịch sử.
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div
              key={rec._id}
              className="rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2.5 py-0.5 text-xs font-semibold text-[#007aff]">
                    <Calendar className="h-3 w-3" />
                    {rec.session?.sessionDate || rec.createdAt.slice(0, 10)}
                  </span>
                  <span className="text-xs font-semibold text-[#1d1d1f]">
                    {rec.session?.title || "Buổi học"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-[#48484a]">
                    {ASSISTANCE_LABELS[rec.assistanceLevel] || rec.assistanceLevel}
                  </span>
                  <span className="rounded-full bg-[#5856d6]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#5856d6]">
                    Mức {rec.masteryBefore} → {rec.masteryAfter}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs">
                {rec.activities && (
                  <div>
                    <p className="font-semibold text-[#6e6e73] uppercase text-[10px] tracking-wider">
                      Đã làm gì?
                    </p>
                    <p className="mt-0.5 text-[#1d1d1f] whitespace-pre-wrap">
                      {rec.activities}
                    </p>
                  </div>
                )}
                {rec.results && (
                  <div>
                    <p className="font-semibold text-[#34c759] uppercase text-[10px] tracking-wider">
                      Kết quả
                    </p>
                    <p className="mt-0.5 text-[#1d1d1f] whitespace-pre-wrap">
                      {rec.results}
                    </p>
                  </div>
                )}
                {rec.mistakes && (
                  <div>
                    <p className="font-semibold text-[#ff3b30] uppercase text-[10px] tracking-wider">
                      Lỗi sai
                    </p>
                    <p className="mt-0.5 text-[#1d1d1f] whitespace-pre-wrap">
                      {rec.mistakes}
                    </p>
                  </div>
                )}
                {rec.assessment && (
                  <div>
                    <p className="font-semibold text-[#5856d6] uppercase text-[10px] tracking-wider">
                      Đánh giá
                    </p>
                    <p className="mt-0.5 text-[#1d1d1f] whitespace-pre-wrap">
                      {rec.assessment}
                    </p>
                  </div>
                )}
                {rec.reviewPoints && (
                  <div>
                    <p className="font-semibold text-[#ff9500] uppercase text-[10px] tracking-wider">
                      Cần ôn tiếp
                    </p>
                    <p className="mt-0.5 text-[#1d1d1f] whitespace-pre-wrap">
                      {rec.reviewPoints}
                    </p>
                  </div>
                )}
                {rec.masteryOverrideReason && (
                  <p className="rounded-xl bg-[#ff9500]/10 px-2.5 py-1.5 text-[11px] text-[#b25e00]">
                    Ghi đè mức thành thạo: {rec.masteryOverrideReason}
                  </p>
                )}
              </div>

              {rec.exercises && rec.exercises.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[#1d1d1f]">
                    <Code2 className="h-3.5 w-3.5 text-[#007aff]" />
                    Bài tập &amp; Code
                  </p>
                  {rec.exercises.map((ex, i) => (
                    <div
                      key={ex._id || i}
                      className="rounded-xl bg-[#f5f5f7] p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>{ex.title}</span>
                        {ex.score !== null && (
                          <span className="rounded-full bg-[#34c759]/15 px-2 py-0.5 text-[11px] text-[#248a3d]">
                            {ex.score} điểm
                          </span>
                        )}
                      </div>
                      {ex.code && (
                        <pre className="overflow-x-auto rounded-lg bg-[#1d1d1f] p-2.5 font-mono text-[11px] text-[#f5f5f7]">
                          {ex.code}
                        </pre>
                      )}
                      {ex.result && (
                        <p className="text-[#48484a] flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3 text-[#34c759]" />
                          {ex.result}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {rec.questions && rec.questions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[#1d1d1f]">
                    <HelpCircle className="h-3.5 w-3.5 text-[#5856d6]" />
                    Câu hỏi vấn đáp
                  </p>
                  {rec.questions.map((q, i) => (
                    <div
                      key={q._id || i}
                      className="rounded-xl bg-[#f5f5f7] p-2.5 text-xs space-y-1"
                    >
                      <p className="font-medium text-[#1d1d1f]">
                        Hỏi: {q.question}
                      </p>
                      {q.userAnswer && (
                        <p className="text-[#48484a]">Trả lời: {q.userAnswer}</p>
                      )}
                      {q.feedback && (
                        <p className="text-[#5856d6]">Nhận xét: {q.feedback}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {rec.nextReviewDate && (
                <p className="text-[11px] font-medium text-[#86868b] pt-1">
                  Ngày ôn tiếp theo: {rec.nextReviewDate}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <LearningRecordForm
          taskId={taskId}
          taskTitle={taskTitle}
          currentMastery={currentMastery}
          workspaceId={workspaceId}
          masteryLevels={masteryLevels}
          onClose={() => setShowAdd(false)}
          onSaved={onReload}
        />
      )}
    </div>
  );
}
