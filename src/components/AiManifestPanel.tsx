"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText, Star } from "lucide-react";
import type { AiPromptManifest } from "@/lib/services/ai-shared";

const FIELD_LABELS: Record<string, string> = {
  description: "Mô tả",
  knowledge: "Kiến thức cần nắm",
  practice: "Bài tập thực hành",
  notes: "Ghi chú",
  nextReviewDate: "Ngày ôn tiếp",
  dueDate: "Hạn chót",
  startTime: "Giờ bắt đầu",
  endTime: "Giờ kết thúc",
  relatedTasks: "Task liên quan",
  customValues: "Thuộc tính riêng",
  checklistItems: "Checklist",
  learningHistory: "Lịch sử buổi học",
};

export function AiManifestPanel({
  manifest,
  embedded = false,
}: {
  manifest: AiPromptManifest | null;
  embedded?: boolean;
}) {
  const [open, setOpen] = useState(embedded);
  if (!manifest) return null;

  const isExpanded = embedded || open;
  const taskCount = manifest.groups.reduce((s, g) => s + g.tasks.length, 0);
  const checkCount = manifest.groups.reduce(
    (s, g) => s + g.tasks.reduce((ts, t) => ts + t.checklistItems.length, 0),
    0
  );

  return (
    <div className="rounded-xl border border-black/[0.08] bg-white/90 text-[11px]">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-black/[0.06]">
          <span className="flex items-center gap-1.5 font-semibold text-[#1d1d1f]">
            <FileText className="h-3.5 w-3.5 text-[#5856d6]" />
            Trong prompt có gì
          </span>
          <span className="text-[10.5px] text-[#6e6e73] tabular-nums">
            {manifest.groups.length} nhóm · {taskCount} bài · {checkCount} checklist
            {manifest.sessions.length > 0
              ? ` · ${manifest.sessions.length} buổi`
              : ""}{" "}
            · {manifest.totalChars.toLocaleString("vi-VN")} ký tự
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-black/[0.03] rounded-xl"
        >
          <span className="flex items-center gap-1.5 font-semibold text-[#1d1d1f]">
            {open ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#86868b]" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-[#86868b]" />
            )}
            <FileText className="h-3.5 w-3.5 text-[#5856d6]" />
            Trong prompt có gì
          </span>
          <span className="text-[10.5px] text-[#6e6e73] tabular-nums">
            {manifest.groups.length} nhóm · {taskCount} bài · {checkCount} checklist
            {manifest.sessions.length > 0
              ? ` · ${manifest.sessions.length} buổi`
              : ""}{" "}
            · {manifest.totalChars.toLocaleString("vi-VN")} ký tự
          </span>
        </button>
      )}

      {isExpanded && (
        <div
          className={`px-3 py-2.5 space-y-3 ${
            embedded ? "" : "border-t border-black/[0.06] max-h-64 overflow-y-auto"
          }`}
        >
          {/* Tree */}
          {manifest.groups.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-semibold text-[#6e6e73] uppercase tracking-wider text-[10px]">
                Cây nội dung kèm theo
              </p>
              {manifest.groups.map((g) => (
                <div key={g.id ?? "__ungrouped__"} className="pl-1 space-y-1">
                  <p className="font-semibold text-[#1d1d1f]">{g.name}</p>
                  {g.tasks.map((t) => (
                    <div key={t.id} className="pl-3 space-y-0.5">
                      <p className="flex items-center gap-1 text-[#48484a]">
                        <span className="font-medium text-[#1d1d1f]">
                          {t.title}
                        </span>
                        {t.taskType === "daily" && (
                          <span className="rounded-full bg-[#ff9500]/15 px-1.5 text-[9.5px] font-semibold text-[#9a5700]">
                            Hằng ngày
                          </span>
                        )}
                        {t.isFocus && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#5856d6]/12 px-1.5 text-[9.5px] font-semibold text-[#5856d6]">
                            <Star className="h-2.5 w-2.5" /> Trọng tâm
                          </span>
                        )}
                      </p>
                      {t.checklistItems.length > 0 && (
                        <ul className="pl-3 space-y-0.5 text-[10.5px] text-[#6e6e73]">
                          {t.checklistItems.map((ci) => (
                            <li key={ci.id} className="flex items-center gap-1">
                              <span>{ci.isCompleted ? "✓" : "○"}</span>
                              <span className={ci.isCompleted ? "line-through" : ""}>
                                {ci.title}
                              </span>
                              {ci.isFocus && (
                                <span className="text-[#ff9500] font-semibold">
                                  ★
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Sessions */}
          {manifest.sessions.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold text-[#6e6e73] uppercase tracking-wider text-[10px]">
                Lịch sử buổi học đính kèm ({manifest.sessions.length})
              </p>
              <ul className="space-y-0.5 text-[#48484a]">
                {manifest.sessions.map((s) => (
                  <li key={s.id}>
                    <code className="text-[10px]">{s.sessionDate}</code> — {s.title}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Field stats */}
          <div className="space-y-1">
            <p className="font-semibold text-[#6e6e73] uppercase tracking-wider text-[10px]">
              Độ đầy đủ trường dữ liệu
            </p>
            <div className="flex flex-wrap gap-1">
              {manifest.fieldStats.filled.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-[#34c759]/12 px-2 py-0.5 text-[10px] font-medium text-[#248a3d]"
                >
                  ✓ {FIELD_LABELS[f] || f}
                </span>
              ))}
              {manifest.fieldStats.empty.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] text-[#86868b]"
                >
                  ○ {FIELD_LABELS[f] || f} (trống)
                </span>
              ))}
            </div>
          </div>

          {/* Excluded */}
          {manifest.excluded.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold text-[#9a5700] uppercase tracking-wider text-[10px]">
                Phần không đưa vào prompt ({manifest.excluded.length})
              </p>
              <ul className="space-y-0.5 text-[10.5px] text-[#6e6e73]">
                {manifest.excluded.map((ex, i) => (
                  <li key={i}>
                    • <strong>{ex.label}:</strong> {ex.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
