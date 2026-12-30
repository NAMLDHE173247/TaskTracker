"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
  CustomFieldDTO,
  GroupDTO,
  StatusDTO,
  TaskDTO,
} from "@/types/tracker";

const AGE_ORDER = ["6+", "13+", "16+", "18+"] as const;
type AgeStage = (typeof AGE_ORDER)[number] | "__other";

const STAGE_META: Record<
  AgeStage,
  { badge: string; title: string; description: string; color: string }
> = {
  "6+": {
    badge: "6+",
    title: "Thiếu nhi (Khởi đầu & Giải trí)",
    description: "Hoạt hình, đồng thoại, siêu nhân và giải trí nhẹ nhàng.",
    color: "#34c759",
  },
  "13+": {
    badge: "13+",
    title: "Thiếu niên (Phiêu lưu & Trưởng thành)",
    description: "Shonen, siêu anh hùng, thần thoại, võ thuật và tuổi học trò.",
    color: "#007aff",
  },
  "16+": {
    badge: "16+",
    title: "Thanh niên (Sử thi, Xã hội & Thế giới quan)",
    description: "Lịch sử, kiếm hiệp, tiên hiệp, văn học hiện thực, hài sâu sắc.",
    color: "#ff9500",
  },
  "18+": {
    badge: "18+",
    title: "Trưởng thành (Triết lý, Tâm lý sâu & Hắc ám)",
    description: "Triết học, chính trị – tội phạm, sinh tồn và bi kịch chiều sâu.",
    color: "#af52de",
  },
  __other: {
    badge: "?",
    title: "Chưa phân độ tuổi",
    description: "Các tác phẩm chưa gán độ tuổi cụ thể.",
    color: "#8e8e93",
  },
};

function inferStageFromGroupName(name?: string): AgeStage | null {
  if (!name) return null;
  for (const age of AGE_ORDER) {
    if (name.startsWith(age)) return age;
  }
  return null;
}

export function MediaTimelineView({
  tasks,
  allTasks,
  groups,
  statuses,
  customFields,
  onStatusChange,
}: {
  tasks: TaskDTO[];
  allTasks: TaskDTO[];
  groups: GroupDTO[];
  statuses: StatusDTO[];
  customFields: CustomFieldDTO[];
  onStatusChange: (taskId: string, nextStatusId: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const groupMap = new Map(groups.map((g) => [g._id, g]));
  const statusMap = new Map(statuses.map((s) => [s._id, s]));
  const cfMap = new Map(customFields.map((cf) => [cf.key, cf]));

  function getOptionLabel(fieldKey: string, val: unknown): string {
    if (val === undefined || val === null || val === "") return "";
    const cf = cfMap.get(fieldKey);
    if (cf?.type === "select") {
      return cf.options.find((o) => o.id === String(val))?.label ?? String(val);
    }
    return String(val);
  }

  function resolveStage(task: TaskDTO): AgeStage {
    const rawAge = task.customValues?.age_rating;
    if (typeof rawAge === "string" && (AGE_ORDER as readonly string[]).includes(rawAge)) {
      return rawAge as AgeStage;
    }
    // Fallback to groupId when cf:age_rating is empty so edits stay consistent.
    if (task.groupId) {
      const grp = groupMap.get(task.groupId);
      const inferred = inferStageFromGroupName(grp?.name);
      if (inferred) return inferred;
    }
    return "__other";
  }

  const groupedFiltered = new Map<AgeStage, TaskDTO[]>();
  const groupedTotal = new Map<AgeStage, number>();
  for (const stage of [...AGE_ORDER, "__other"] as AgeStage[]) {
    groupedFiltered.set(stage, []);
    groupedTotal.set(stage, 0);
  }
  for (const t of allTasks) {
    const st = resolveStage(t);
    groupedTotal.set(st, (groupedTotal.get(st) ?? 0) + 1);
  }
  for (const t of tasks) {
    const st = resolveStage(t);
    groupedFiltered.get(st)!.push(t);
  }

  const stagesToRender = ([...AGE_ORDER, "__other"] as AgeStage[]).filter(
    (stage) => stage !== "__other" || (groupedTotal.get(stage) ?? 0) > 0
  );

  return (
    <div className="relative space-y-5 pl-3 sm:pl-6">
      {/* Vertical timeline spine */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-[1.15rem] sm:left-[1.9rem] top-4 bottom-4 w-px bg-black/10 dark:bg-white/[0.12]"
      />

      {stagesToRender.map((stage) => {
        const meta = STAGE_META[stage];
        const items = groupedFiltered.get(stage) ?? [];
        const total = groupedTotal.get(stage) ?? 0;
        const isCollapsed = collapsed[stage] ?? false;

        return (
          <section key={stage} className="relative">
            {/* Stage dot on the vertical spine */}
            <span
              aria-hidden
              className="absolute -left-[0.42rem] sm:-left-[0.42rem] top-3.5 h-3.5 w-3.5 rounded-full ring-4 ring-[var(--bg-canvas)]"
              style={{ backgroundColor: meta.color }}
            />

            <div className="ml-5 sm:ml-6 mac-card rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [stage]: !isCollapsed }))
                }
                className="flex w-full items-center justify-between gap-3 bg-[#f5f5f7]/60 dark:bg-white/[0.04] px-5 py-3.5 border-b border-black/[0.05] dark:border-white/[0.08] text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#86868b]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#86868b]" />
                  )}
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.badge}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
                      {meta.title}
                    </h2>
                    <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#9aa0a6]">
                      {meta.description}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-black/[0.06] dark:bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#6e6e73] dark:text-[#b0b5bc] tabular-nums">
                  {items.length !== total ? `${items.length}/${total}` : total}
                </span>
              </button>

              {!isCollapsed && (
                <div className="p-4">
                  {items.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#86868b]">
                      Không có tác phẩm nào khớp bộ lọc trong mốc {meta.badge}.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {items.map((task) => {
                        const status = task.statusId ? statusMap.get(task.statusId) : undefined;
                        const genre = getOptionLabel("genre", task.customValues?.genre);
                        const region = getOptionLabel("region_group", task.customValues?.region_group);
                        const country = getOptionLabel("country", task.customValues?.country);
                        const access = getOptionLabel("access_level", task.customValues?.access_level);
                        const style = getOptionLabel("style", task.customValues?.style);
                        const consumed = getOptionLabel("consumed_format", task.customValues?.consumed_format);
                        const original = getOptionLabel("original_format", task.customValues?.original_format);
                        const reason = getOptionLabel("decision_reason", task.customValues?.decision_reason);

                        return (
                          <article
                            key={task._id}
                            className="flex flex-col justify-between gap-2.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#f5f5f7]/60 dark:bg-white/[0.04] p-3.5 transition hover:border-black/[0.12] dark:hover:border-white/[0.16]"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  href={`/tasks/${task._id}`}
                                  className="text-sm font-semibold leading-snug text-[#1d1d1f] dark:text-[#e3e3e3] hover:text-[#007aff] dark:hover:text-[#60a5fa] line-clamp-2"
                                >
                                  {task.title}
                                </Link>
                                <select
                                  aria-label={`Trạng thái ${task.title}`}
                                  value={task.statusId || ""}
                                  onChange={(e) => onStatusChange(task._id, e.target.value)}
                                  className="shrink-0 max-w-[138px] rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium focus:outline-none"
                                  style={
                                    status
                                      ? { color: status.color, borderColor: `${status.color}55` }
                                      : undefined
                                  }
                                >
                                  {statuses.map((s) => (
                                    <option key={s._id} value={s._id}>
                                      {s.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="flex flex-wrap gap-1.5 text-[11px]">
                                {genre && (
                                  <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[#48484a] dark:text-[#c7cbd1]">
                                    {genre}
                                  </span>
                                )}
                                {(region || country) && (
                                  <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[#48484a] dark:text-[#c7cbd1]">
                                    {[region, country].filter(Boolean).join(" · ")}
                                  </span>
                                )}
                                {access && (
                                  <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 font-medium text-[#6e6e73] dark:text-[#9aa0a6]">
                                    {access}
                                  </span>
                                )}
                              </div>

                              {style && (
                                <p className="text-[11px] leading-relaxed text-[#48484a] dark:text-[#b0b5bc]">
                                  <span className="font-medium text-[#6e6e73] dark:text-[#9aa0a6]">Phong cách: </span>
                                  {style}
                                </p>
                              )}
                            </div>

                            {(consumed || original || reason) && (
                              <div className="border-t border-black/[0.05] dark:border-white/[0.08] pt-2 text-[11px] leading-relaxed text-[#6e6e73] dark:text-[#9aa0a6] space-y-0.5">
                                {(consumed || original) && (
                                  <p className="truncate">
                                    {[consumed, original].filter(Boolean).join(" · ")}
                                  </p>
                                )}
                                {reason && (
                                  <p className="line-clamp-2 text-[#48484a] dark:text-[#c7cbd1]">
                                    {reason}
                                  </p>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
