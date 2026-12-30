"use client";

import { useEffect, useRef, useState } from "react";
import {
  Ban,
  Calendar,
  Check,
  ChevronDown,
  Database,
  Download,
  LogOut,
  Palette,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import {
  CALENDAR_BORDER_OPTIONS,
  CALENDAR_STORAGE_KEYS,
  readCalendarBorderStyle,
  readCalendarColorMode,
  readCalendarTaskColors,
  type CalendarBorderStyle,
  type CalendarColorMode,
} from "@/lib/domain/calendar-colors";
import { CalendarColorSwatches } from "./CalendarColorSwatches";
import { useTheme, type ThemePreference } from "./ThemeProvider";

export const PREFS_CHANGE_EVENT = "tasktracker-prefs-change";

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "Theo cài đặt hệ thống" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

type SettingsTab = "appearance" | "calendar" | "data" | "account";
type FontSizeOption = "sm" | "md" | "lg" | "xl";

const FONT_SIZE_OPTIONS: Array<{ value: FontSizeOption; label: string }> = [
  { value: "sm", label: "Nhỏ" },
  { value: "md", label: "Vừa" },
  { value: "lg", label: "Lớn" },
  { value: "xl", label: "Rất lớn" },
];

function dispatchPrefsChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PREFS_CHANGE_EVENT));
  }
}

export function SystemSettingsModal({
  onClose,
  onLogout,
}: {
  onClose: () => void;
  onLogout: () => void;
}) {
  const { preference, setPreference } = useTheme();
  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [themeDropdownOpen, setThemeDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [colorMode, setColorMode] = useState<CalendarColorMode>("auto");
  const [borderStyle, setBorderStyle] = useState<CalendarBorderStyle>("full");
  const [customColorCount, setCustomColorCount] = useState(0);
  const [fontSize, setFontSize] = useState<FontSizeOption>("md");
  const [hourHeight, setHourHeight] = useState<number>(80);
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    setColorMode(readCalendarColorMode());
    setBorderStyle(readCalendarBorderStyle());
    setCustomColorCount(Object.keys(readCalendarTaskColors()).length);
    try {
      const savedSize = localStorage.getItem(CALENDAR_STORAGE_KEYS.fontSize);
      if (
        savedSize === "sm" ||
        savedSize === "md" ||
        savedSize === "lg" ||
        savedSize === "xl"
      ) {
        setFontSize(savedSize);
      }
      const savedHeight = Number(
        localStorage.getItem(CALENDAR_STORAGE_KEYS.hourHeight)
      );
      if (savedHeight >= 48 && savedHeight <= 180) {
        setHourHeight(savedHeight);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (themeDropdownOpen) setThemeDropdownOpen(false);
        else onClose();
      }
    }
    function handleDown(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setThemeDropdownOpen(false);
      }
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleDown);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleDown);
    };
  }, [onClose, themeDropdownOpen]);

  function flashNotice(msg: string) {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? "" : curr));
    }, 2200);
  }

  function handleColorMode(mode: CalendarColorMode) {
    setColorMode(mode);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.colorMode, mode);
    } catch {
      // ignore
    }
    dispatchPrefsChange();
  }

  function handleFontSize(size: FontSizeOption) {
    setFontSize(size);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.fontSize, size);
    } catch {
      // ignore
    }
    dispatchPrefsChange();
  }

  function handleHourHeight(val: number) {
    const clamped = Math.min(180, Math.max(48, val));
    setHourHeight(clamped);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.hourHeight, String(clamped));
    } catch {
      // ignore
    }
    dispatchPrefsChange();
  }

  function handleResetTaskColors() {
    try {
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.taskColors);
    } catch {
      // ignore
    }
    setCustomColorCount(0);
    dispatchPrefsChange();
    flashNotice("Đã đặt lại màu riêng cho tất cả việc trên lịch.");
  }

  function handleBorderStyle(next: CalendarBorderStyle) {
    setBorderStyle(next);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.borderStyle, next);
    } catch {
      // ignore
    }
    dispatchPrefsChange();
  }

  function handleResetAllPreferences() {
    try {
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.colorMode);
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.taskColors);
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.showBorder);
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.borderStyle);
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.fontSize);
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.hourHeight);
    } catch {
      // ignore
    }
    setPreference("dark");
    setColorMode("auto");
    setBorderStyle("full");
    setCustomColorCount(0);
    setFontSize("md");
    setHourHeight(80);
    dispatchPrefsChange();
    flashNotice("Đã khôi phục cài đặt giao diện mặc định.");
  }

  const currentThemeLabel =
    THEME_OPTIONS.find((o) => o.value === preference)?.label ||
    "Theo cài đặt hệ thống";

  const navItems: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "appearance", label: "Giao diện", icon: Palette },
    { id: "calendar", label: "Lịch Daily", icon: Calendar },
    { id: "data", label: "Dữ liệu & Sao lưu", icon: Database },
    { id: "account", label: "Tài khoản", icon: LogOut },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cài đặt hệ thống"
        className="flex h-[min(560px,86vh)] w-full max-w-3xl flex-col sm:flex-row overflow-hidden rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202124] shadow-[0_24px_64px_rgba(0,0,0,0.3)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.7)]"
      >
        {/* Left Navigation */}
        <nav className="flex sm:w-52 shrink-0 flex-row sm:flex-col gap-1 overflow-x-auto border-b sm:border-b-0 sm:border-r border-black/[0.07] dark:border-white/[0.09] bg-[#f5f5f7]/80 dark:bg-[#18191b] p-3">
          <div className="hidden sm:flex items-center gap-2 px-2.5 pb-2.5 text-xs font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#9aa0a6]">
            <Settings className="h-3.5 w-3.5" />
            Cài đặt
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                  active
                    ? "bg-black/[0.07] dark:bg-white/[0.1] text-[#1d1d1f] dark:text-white"
                    : "text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[#1d1d1f] dark:hover:text-[#e3e3e3]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.09] px-6 py-4">
            <h2 className="text-base font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
              {navItems.find((n) => n.id === tab)?.label}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cài đặt"
              className="rounded-lg p-1.5 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {notice && (
              <div
                role="status"
                className="rounded-xl bg-[#34c759]/12 px-3 py-2 text-xs font-medium text-[#1d7a34] dark:text-[#a7f3d0]"
              >
                {notice}
              </div>
            )}

            {tab === "appearance" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Chủ đề
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Chọn chủ đề cho TaskTracker trên thiết bị này
                    </p>
                  </div>

                  {/* Notion-style theme selector */}
                  <div ref={dropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setThemeDropdownOpen((v) => !v)}
                      aria-haspopup="listbox"
                      aria-expanded={themeDropdownOpen}
                      className="inline-flex min-w-[188px] items-center justify-between gap-2 rounded-lg border border-black/[0.12] dark:border-white/[0.16] bg-white dark:bg-[#2a2b2f] px-3 py-1.5 text-[13px] font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.03] dark:hover:bg-white/[0.08] transition"
                    >
                      <span>{currentThemeLabel}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-[#86868b]" />
                    </button>

                    {themeDropdownOpen && (
                      <div
                        role="listbox"
                        aria-label="Chọn chủ đề"
                        className="absolute right-0 top-full z-20 mt-1.5 w-[212px] rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#25262a] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.2)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.65)]"
                      >
                        {THEME_OPTIONS.map((opt) => {
                          const selected = preference === opt.value;
                          return (
                            <button
                              key={opt.value}
                              role="option"
                              aria-selected={selected}
                              type="button"
                              onClick={() => {
                                setPreference(opt.value);
                                setThemeDropdownOpen(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                                selected
                                  ? "bg-black/[0.06] dark:bg-white/[0.1] font-medium text-[#1d1d1f] dark:text-white"
                                  : "text-[#48484a] dark:text-[#d1d5db] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selected && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#1d1d1f] dark:text-white" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                    Màu nền mặc định ô lịch
                  </div>
                  <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                    Ưu tiên các màu nhạt trong suốt để dễ nhìn xuyên đường kẻ giờ phía sau.
                  </p>
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleColorMode("auto")}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          colorMode === "auto"
                            ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff] dark:border-[#8ab4f8] dark:bg-[#8ab4f8]/15 dark:text-[#bfdbfe]"
                            : "border-black/[0.1] dark:border-white/[0.14] text-[#48484a] dark:text-[#d1d5db] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <span>Tự động nhiều màu</span>
                        <span className="flex -space-x-1">
                          {["#60a5fa", "#34d399", "#a78bfa", "#fb923c"].map((c) => (
                            <span
                              key={c}
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-white dark:ring-[#202124]"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleColorMode("none")}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          colorMode === "none"
                            ? "border-[#007aff] bg-[#007aff]/10 text-[#007aff] dark:border-[#8ab4f8] dark:bg-[#8ab4f8]/15 dark:text-[#bfdbfe]"
                            : "border-black/[0.1] dark:border-white/[0.14] text-[#48484a] dark:text-[#d1d5db] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Không màu</span>
                      </button>
                    </div>
                    <CalendarColorSwatches
                      selected={
                        colorMode === "auto" || colorMode === "none"
                          ? null
                          : colorMode
                      }
                      columnsClass="grid-cols-8 gap-1.5"
                      swatchHeightClass="h-8"
                      onSelect={(id) => handleColorMode(id)}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div>
                        <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                          Kiểu viền ô lịch
                        </div>
                        <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                          Chọn đầy đủ viền, bỏ viền ô lịch, hoặc tối giản không đường kẻ.
                        </p>
                      </div>
                      <div className="inline-flex rounded-xl bg-black/[0.05] dark:bg-white/[0.07] p-0.5">
                        {CALENDAR_BORDER_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => handleBorderStyle(opt.key)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                              borderStyle === opt.key
                                ? "bg-white dark:bg-[#3a3b40] text-[#1d1d1f] dark:text-white shadow-xs"
                                : "text-[#6e6e73] dark:text-[#9aa0a6] hover:text-[#1d1d1f] dark:hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "calendar" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
                  <div>
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Cỡ chữ trên lịch
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Áp dụng cho tên việc và mốc giờ trên Daily Tasks.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-black/[0.05] dark:bg-white/[0.07] p-0.5">
                    {FONT_SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleFontSize(opt.value)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          fontSize === opt.value
                            ? "bg-white dark:bg-[#3a3b40] text-[#1d1d1f] dark:text-white shadow-xs"
                            : "text-[#6e6e73] dark:text-[#9aa0a6] hover:text-[#1d1d1f] dark:hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                        Chiều cao mỗi khung giờ
                      </div>
                      <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                        Tăng lên để các ô ngắn dễ đọc hơn, giảm để nhìn bao quát cả ngày.
                      </p>
                    </div>
                    <span className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#1d1d1f] dark:text-[#e3e3e3]">
                      {hourHeight}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={180}
                    step={4}
                    value={hourHeight}
                    onChange={(e) => handleHourHeight(Number(e.target.value))}
                    className="w-full accent-[#007aff]"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Màu riêng của từng việc
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Hiện có {customColorCount} việc đang đặt màu tùy chỉnh.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={customColorCount === 0}
                    onClick={handleResetTaskColors}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.14] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.07] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Đặt lại
                  </button>
                </div>
              </div>
            )}

            {tab === "data" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
                  <div>
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Sao lưu toàn bộ dữ liệu (JSON)
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Tải xuống bản sao lưu workspace, task, nhật ký buổi học và lịch lặp.
                    </p>
                  </div>
                  <a
                    href="/api/export/json"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0066d6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải Backup
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Khôi phục cài đặt giao diện mặc định
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Đặt lại chủ đề, cỡ chữ, chiều cao giờ và toàn bộ màu sắc lịch trên thiết bị này.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAllPreferences}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.12] dark:border-white/[0.16] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Đặt lại mặc định
                  </button>
                </div>
              </div>
            )}

            {tab === "account" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      Đăng xuất khỏi thiết bị này
                    </div>
                    <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6]">
                      Bạn sẽ cần nhập lại mật khẩu truy cập cá nhân khi mở lại.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff3b30]/12 px-3.5 py-1.5 text-xs font-semibold text-[#d93025] dark:text-[#ff6961] hover:bg-[#ff3b30]/20"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Đăng xuất
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
