"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  MessageSquareCode,
  RotateCcw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";

const FLOW_STEPS = [
  {
    num: 1,
    title: "Cập nhật thành phần",
    shortTag: "Tạo lộ trình",
    subtitle: "Tạo lộ trình (lần đầu, hoặc khi cần thêm/sửa bài)",
    detail:
      "Mở một List → bấm nút Cập nhật thành phần → Copy Prompt thành phần gửi AI duyệt lộ trình và xuất JSON → dán lại để tạo Giai đoạn, Nội dung học và tối thiểu 5 Checklist chính (Lý thuyết, Phỏng vấn, Bài tập).",
    where: "app" as const,
  },
  {
    num: 2,
    title: "Bấm Học tiếp",
    shortTag: "Chọn List, phút",
    subtitle: "Chọn List, thời lượng (30/45/60/90 phút), chế độ học",
    detail:
      "Bấm Cập nhật tiến độ trong List (hoặc vào Prompt Learn) → chọn Thời lượng & Chế độ (Ôn tập / Học mới) → bấm Copy Học tiếp (đã kèm sẵn dữ liệu trọng tâm, lỗi tồn và mẫu JSON).",
    where: "app" as const,
  },
  {
    num: 3,
    title: "Dán vào chat & học",
    shortTag: "/nop /bi /loi /hoc",
    subtitle: "Mở chat mới, dán 1 lần và tương tác với AI",
    detail:
      "Dán 1 lần vào ChatGPT / Gemini / Claude. AI dạy từng bước, chấm điểm dựa trên code & output chạy thật, hỏi Code Ownership để chống học vẹt.",
    where: "ai" as const,
  },
  {
    num: 4,
    title: "Gõ /end",
    shortTag: "Nhận JSON",
    subtitle: "Trả lời 2 câu check trí nhớ nóng, nhận JSON",
    detail:
      "Khi học xong gõ /end (hoặc dùng nút Kết thúc buổi dự phòng nếu chat quá dài). Trả lời 2 câu kiểm tra nhanh rồi nhận 1 khối JSON tổng hợp buổi học.",
    where: "ai" as const,
  },
  {
    num: 5,
    title: "Cập nhật tiến độ",
    shortTag: "Dán JSON & lưu",
    subtitle: "Dán JSON, xem trước, xác nhận",
    detail:
      "Bấm Cập nhật tiến độ → dán khối JSON AI vừa trả về vào Bước 2 → bấm Xem trước thay đổi để kiểm tra trạng thái, mức thành thạo, checklist, ngày ôn → Xác nhận.",
    where: "app" as const,
  },
  {
    num: 6,
    title: "Lưu & xếp lịch ôn",
    shortTag: "1→3→7→14→30d",
    subtitle: "Xem ở Daily Tasks, tab Ôn tập & Nhật ký buổi học",
    detail:
      "Hệ thống tự tạo Nhật ký buổi học, cập nhật tiến độ và tính ngày ôn tiếp theo (1 → 3 → 7 → 14 → 30 ngày) cho buổi học sau.",
    where: "app" as const,
  },
];

const BUTTON_GUIDE = [
  {
    name: "Cập nhật thành phần",
    badgeClass: "bg-[#007aff]/12 text-[#007aff]",
    when: "Thêm, sửa, đổi tên, di chuyển giai đoạn và bài học; khởi tạo checklist khung (>= 5 mục gồm Lý thuyết, Phỏng vấn, Bài tập).",
  },
  {
    name: "Học tiếp (trong Cập nhật tiến độ)",
    badgeClass: "bg-[#5856d6]/12 text-[#5856d6]",
    when: "Mở chat mới, dán 1 lần là học được ngay theo thời lượng & chế độ. Kết thúc buổi bằng cách gõ /end.",
  },
  {
    name: "Kết thúc buổi (dự phòng)",
    badgeClass: "bg-[#ff9500]/12 text-[#b25e00]",
    when: "Dùng khi đoạn chat quá dài khiến AI quên mẫu JSON chuẩn; chỉ cần dán vào chat để AI xuất lại JSON.",
  },
];

const QUICK_COMMANDS = [
  {
    cmd: "/nop [code + output + gợi ý đã dùng]",
    desc: "Nộp bài để AI chấm 100đ có bằng chứng, chỉ tối đa 3 lỗi nặng nhất, cho sửa 1 lần nếu chưa đạt rồi mới đưa đáp án & quy luật.",
  },
  {
    cmd: "/bi [đã thử gì]",
    desc: "Xin gợi ý cấp (a) hướng nghĩ. Ghi /bi b để chỉ vị trí sai, hoặc /bi c để xem pseudo-code.",
  },
  {
    cmd: "/loi [code + lỗi]",
    desc: "Gửi code bị lỗi để AI hỏi ngược 2 câu giúp bạn tự tìm nguyên nhân trước khi giải thích.",
  },
  {
    cmd: "/hoc [khái niệm]",
    desc: "Giải thích nhanh tối đa 10 dòng kèm ví dụ thực tế và 1 câu check hiểu ngay.",
  },
  {
    cmd: "/feynman [khái niệm + lời giải thích]",
    desc: "Tự diễn giải lại kiến thức để AI soi chỗ mơ hồ/sai và hỏi 1 câu \"Nếu... thì sao?\".",
  },
  {
    cmd: "/check [khái niệm]",
    desc: "Nhận ngay 1 bài mini hoặc câu hỏi bẫy để kiểm chứng hiểu thật.",
  },
  {
    cmd: "/end",
    desc: "Chạy quy trình kết thúc buổi: hỏi 2 câu trí nhớ nóng → đánh giá → bài tập 15 phút → xuất khối JSON cập nhật.",
  },
];

export function AppGuideView() {
  const [activeStepNum, setActiveStepNum] = useState<number | null>(null);
  const [openSection, setOpenSection] = useState<
    "buttons" | "commands" | "rules" | null
  >(null);

  const selectedStep =
    FLOW_STEPS.find((s) => s.num === activeStepNum) ?? null;

  function toggleSection(sec: "buttons" | "commands" | "rules") {
    setOpenSection((curr) => (curr === sec ? null : sec));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#86868b]">
            Tổng quan / Hướng dẫn sử dụng
          </p>
          <h1 className="mt-0.5 flex items-center gap-2 text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
            <BookOpen className="h-6 w-6 text-[#007aff]" />
            Cách sử dụng TaskTracker
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73] dark:text-[#9aa0a6]">
            Bấm vào từng bước trên sơ đồ ngang hoặc các mục bên dưới để xem chi tiết.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/prompts"
            className="ios-press inline-flex items-center gap-1.5 rounded-xl bg-[#5856d6] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#4745b8]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Mở Prompt Learn
          </Link>
          <Link
            href="/daily"
            className="ios-press inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-3.5 py-2 text-xs font-medium text-[#1d1d1f] shadow-xs hover:bg-[#f5f5f7]"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[#007aff]" />
            Xem Daily Tasks
          </Link>
        </div>
      </div>

      {/* Horizontal PlantUML-style Flowchart */}
      <div className="mac-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
              Sơ đồ vòng lặp buổi học (6 bước)
            </h2>
            <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
              Click vào từng ô để mở rộng hướng dẫn chi tiết của bước đó.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0f6b53] dark:text-[#34d399]">
              <span className="h-3 w-3 rounded border border-[#10b981]/60 bg-[#10b981]/15" />
              Trong TaskTracker
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#4338ca] dark:text-[#818cf8]">
              <span className="h-3 w-3 rounded border border-[#5856d6]/60 bg-[#5856d6]/15" />
              Trong chat với AI
            </span>
          </div>
        </div>

        {/* PlantUML-like horizontal nodes + arrows */}
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[820px] space-y-3">
            <div className="flex items-stretch justify-between gap-1.5">
              {FLOW_STEPS.map((step, idx) => {
                const isApp = step.where === "app";
                const isActive = activeStepNum === step.num;
                return (
                  <div
                    key={step.num}
                    className="flex flex-1 items-center gap-1.5 min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setActiveStepNum((curr) =>
                          curr === step.num ? null : step.num
                        )
                      }
                      className={`group flex-1 rounded-xl border-2 px-3 py-3 text-left transition cursor-pointer min-w-0 ${
                        isApp
                          ? isActive
                            ? "border-[#0f8a68] bg-[#10b981]/18 shadow-sm ring-2 ring-[#10b981]/30"
                            : "border-[#10b981]/45 bg-[#10b981]/[0.07] hover:border-[#0f8a68] hover:bg-[#10b981]/12"
                          : isActive
                            ? "border-[#5856d6] bg-[#5856d6]/20 shadow-sm ring-2 ring-[#5856d6]/30"
                            : "border-[#5856d6]/45 bg-[#5856d6]/[0.08] hover:border-[#5856d6] hover:bg-[#5856d6]/14"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold text-white ${
                            isApp ? "bg-[#0f8a68]" : "bg-[#5856d6]"
                          }`}
                        >
                          {step.num}
                        </span>
                        <span className="text-[10px] font-medium text-[#6e6e73] dark:text-[#9aa0a6]">
                          {isActive ? "Đang xem" : "Chi tiết"}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-semibold leading-snug text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {step.title}
                      </p>
                      <p className="mt-1 truncate font-mono text-[10px] text-[#6e6e73] dark:text-[#9aa0a6]">
                        {step.shortTag}
                      </p>
                    </button>

                    {idx < FLOW_STEPS.length - 1 && (
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#86868b]" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* PlantUML loopback line from Step 6 back to Step 2 */}
            <div className="grid grid-cols-6 gap-1.5 px-1">
              <div />
              <div className="col-span-5 flex flex-col items-stretch">
                <div className="flex items-center justify-between px-[8%]">
                  <span className="text-[11px] font-bold text-[#0f8a68]">▲</span>
                  <span className="h-2.5 border-r-2 border-[#86868b]/60" />
                </div>
                <div className="relative mx-[8%] h-3 rounded-b-xl border-b-2 border-l-2 border-r-2 border-[#86868b]/60">
                  <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-2.5 py-0.5 text-[11px] font-medium text-[#48484a] border border-black/[0.08] dark:bg-[#2a2d34] dark:text-[#e3e3e3]">
                    <RotateCcw className="h-3 w-3 text-[#0f8a68]" />
                    Buổi sau lặp lại từ Bước 2
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Click-to-reveal Step Detail Panel */}
        {selectedStep && (
          <div
            className={`rounded-2xl border p-4 transition ${
              selectedStep.where === "app"
                ? "border-[#10b981]/35 bg-[#10b981]/[0.06]"
                : "border-[#5856d6]/35 bg-[#5856d6]/[0.06]"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${
                      selectedStep.where === "app"
                        ? "bg-[#0f8a68]"
                        : "bg-[#5856d6]"
                    }`}
                  >
                    {selectedStep.num}
                  </span>
                  <h3 className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {selectedStep.title}
                  </h3>
                  <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-[#48484a] border border-black/[0.06]">
                    {selectedStep.subtitle}
                  </span>
                </div>
                <p className="pl-8 text-xs leading-relaxed text-[#48484a] dark:text-[#c4c7c5]">
                  {selectedStep.detail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveStepNum(null)}
                className="rounded-full p-1 text-[#86868b] hover:bg-black/5"
                title="Đóng chi tiết"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Reference Sections (hidden by default, click to expand) */}
      <div className="space-y-3">
        {/* Section 1: Buttons */}
        <div className="mac-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("buttons")}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-black/[0.02]"
          >
            <div className="flex items-center gap-2.5">
              <Layers className="h-4 w-4 text-[#007aff]" />
              <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Khi nào dùng nút nào? (3 nút chính)
              </span>
            </div>
            {openSection === "buttons" ? (
              <ChevronDown className="h-4 w-4 text-[#86868b]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#86868b]" />
            )}
          </button>

          {openSection === "buttons" && (
            <div className="grid gap-3 border-t border-black/[0.06] p-5 md:grid-cols-3">
              {BUTTON_GUIDE.map((btn) => (
                <div
                  key={btn.name}
                  className="rounded-2xl border border-black/[0.06] bg-white/70 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <span
                    className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold ${btn.badgeClass}`}
                  >
                    {btn.name}
                  </span>
                  <p className="mt-2 text-xs leading-relaxed text-[#48484a] dark:text-[#c4c7c5]">
                    {btn.when}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Quick Commands */}
        <div className="mac-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("commands")}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-black/[0.02]"
          >
            <div className="flex items-center gap-2.5">
              <Terminal className="h-4 w-4 text-[#5856d6]" />
              <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Lệnh nhanh trong lúc chat với AI (7 lệnh)
              </span>
            </div>
            {openSection === "commands" ? (
              <ChevronDown className="h-4 w-4 text-[#86868b]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#86868b]" />
            )}
          </button>

          {openSection === "commands" && (
            <div className="grid gap-2.5 border-t border-black/[0.06] p-5 md:grid-cols-2">
              {QUICK_COMMANDS.map((item) => (
                <div
                  key={item.cmd}
                  className="rounded-2xl border border-black/[0.06] bg-white/70 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <code className="text-xs font-semibold text-[#5856d6] dark:text-[#a5b4fc]">
                    {item.cmd}
                  </code>
                  <p className="mt-1 text-xs leading-relaxed text-[#48484a] dark:text-[#c4c7c5]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 3: Mastery & Review Schedule */}
        <div className="mac-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("rules")}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-black/[0.02]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#34c759]" />
              <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Thang thành thạo (0 → 4), Chấm điểm & Chu kỳ ôn tập
              </span>
            </div>
            {openSection === "rules" ? (
              <ChevronDown className="h-4 w-4 text-[#86868b]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#86868b]" />
            )}
          </button>

          {openSection === "rules" && (
            <div className="grid gap-5 border-t border-black/[0.06] p-5 md:grid-cols-2">
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  Thang thành thạo (0 → 4)
                </h3>
                <ul className="space-y-1.5 text-xs text-[#48484a] dark:text-[#c4c7c5]">
                  <li><strong>Mức 0:</strong> Chưa học</li>
                  <li><strong>Mức 1:</strong> Hiểu lý thuyết</li>
                  <li><strong>Mức 2:</strong> Cần xem mẫu code / có gợi ý</li>
                  <li><strong>Mức 3:</strong> Tự code độc lập</li>
                  <li><strong>Mức 4:</strong> Làm chủ, áp dụng vào project &amp; giải thích được</li>
                </ul>
                <p className="rounded-xl bg-[#ff9500]/10 px-3 py-2 text-xs text-[#9a5700] dark:text-[#fbbf24]">
                  Để đạt <strong>Mức 3 hoặc 4</strong>, bắt buộc có ít nhất <strong>2 ngày khác nhau</strong> tự làm độc lập (<code>assistanceLevel = &quot;none&quot;</code>).
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  <MessageSquareCode className="h-3.5 w-3.5 text-[#007aff]" />
                  Chấm điểm &amp; Lịch ôn
                </h3>
                <p className="text-xs leading-relaxed text-[#48484a] dark:text-[#c4c7c5]">
                  <strong>Thang 100đ bài code:</strong> Chức năng (40) · Biên/lỗi (20) · Đặt tên &amp; dễ đọc (15) · Cấu trúc (15) · Tự làm (10). Đạt từ <strong>70đ</strong> trở lên.
                </p>
                <p className="text-xs leading-relaxed text-[#48484a] dark:text-[#c4c7c5]">
                  <strong>Chu kỳ ôn tập giãn cách:</strong> Đạt liên tiếp tăng theo mốc{" "}
                  <span className="font-semibold text-[#007aff]">1 → 3 → 7 → 14 → 30 ngày</span>. Trượt quay về <strong>1 ngày</strong> và không nâng mức.
                </p>
                <div className="flex items-center gap-2 rounded-xl bg-[#5856d6]/10 px-3 py-2 text-xs text-[#4338ca] dark:text-[#a5b4fc]">
                  <Bot className="h-4 w-4 shrink-0" />
                  Mỗi thành phần chuẩn gồm tối thiểu 5 checklist: Lý thuyết, Phỏng vấn và Bài tập.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
