"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Blocks,
  Bot,
  Check,
  Columns3,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FolderPlus,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
} from "lucide-react";

interface MenuActionItem {
  id: string;
  section: string;
  label: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  iconColor?: string;
  hint?: string;
  href?: string;
  disabled?: boolean;
  isToggle?: boolean;
  checked?: boolean;
  closeOnSelect?: boolean;
  onSelect?: () => void;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function formatUpdatedDate(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm} ${day} thg ${month}, ${year}`;
}

export function ListActionsMenu({
  listId,
  isTimelineView,
  loadingCopyFull,
  copiedFull,
  showArchived,
  visibleColumnCount,
  hasActiveView,
  totalTasks,
  completionPercent,
  lastUpdatedAt,
  onCopyFull,
  onPreviewProgress,
  onOpenAiStructure,
  onOpenAiProgress,
  onOpenImport,
  onToggleGroupInput,
  onOpenCustomFields,
  onOpenColumns,
  onToggleArchived,
}: {
  listId: string;
  isTimelineView: boolean;
  loadingCopyFull: boolean;
  copiedFull: boolean;
  showArchived: boolean;
  visibleColumnCount: number;
  hasActiveView: boolean;
  totalTasks: number;
  completionPercent: number;
  lastUpdatedAt?: string | null;
  onCopyFull: () => void;
  onPreviewProgress: () => void;
  onOpenAiStructure: () => void;
  onOpenAiProgress: () => void;
  onOpenImport: () => void;
  onToggleGroupInput: () => void;
  onOpenCustomFields: () => void;
  onOpenColumns: () => void;
  onToggleArchived: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sections = useMemo(() => {
    const groups: Array<{ key: string; items: MenuActionItem[] }> = [];

    if (!isTimelineView) {
      groups.push({
        key: "progress",
        items: [
          {
            id: "copy-full",
            section: "progress",
            label: copiedFull
              ? "Đã copy full tiến độ"
              : loadingCopyFull
                ? "Đang tổng hợp..."
                : "Copy full tiến độ",
            keywords: "sao chep markdown bao cao tien do copy full",
            icon: copiedFull ? Check : Copy,
            iconColor: copiedFull ? "#34c759" : "#8b89f7",
            disabled: loadingCopyFull,
            closeOnSelect: false,
            onSelect: onCopyFull,
          },
          {
            id: "preview-progress",
            section: "progress",
            label: "Xem trước tiến độ",
            keywords: "preview markdown bao cao xem",
            icon: Eye,
            closeOnSelect: true,
            onSelect: onPreviewProgress,
          },
        ],
      });

      groups.push({
        key: "ai",
        items: [
          {
            id: "ai-structure",
            section: "ai",
            label: "Cập nhật thành phần",
            keywords: "ai prompt them sua giai doan noi dung hoc checklist",
            icon: Blocks,
            iconColor: "#3b82f6",
            hint: "AI",
            closeOnSelect: true,
            onSelect: onOpenAiStructure,
          },
          {
            id: "ai-progress",
            section: "ai",
            label: "Cập nhật tiến độ",
            keywords: "ai prompt hoc tiep ket thuc buoi json trang thai",
            icon: Bot,
            iconColor: "#a78bfa",
            hint: "AI",
            closeOnSelect: true,
            onSelect: onOpenAiProgress,
          },
        ],
      });
    }

    groups.push({
      key: "data",
      items: [
        {
          id: "import",
          section: "data",
          label: "Import từ bảng tính",
          keywords: "nhap excel google sheets csv tsv import",
          icon: FileSpreadsheet,
          iconColor: "#34c759",
          closeOnSelect: true,
          onSelect: onOpenImport,
        },
        {
          id: "export-csv",
          section: "data",
          label: "Export CSV",
          keywords: "xuat tai xuong file excel csv export",
          icon: Download,
          iconColor: "#3b82f6",
          href: `/api/export/csv?listId=${listId}`,
          closeOnSelect: true,
        },
      ],
    });

    const viewItems: MenuActionItem[] = [
      {
        id: "add-group",
        section: "view",
        label: "Thêm nhóm / giai đoạn",
        keywords: "tao nhom moi group section",
        icon: FolderPlus,
        closeOnSelect: true,
        onSelect: onToggleGroupInput,
      },
      {
        id: "custom-fields",
        section: "view",
        label: "Custom Fields",
        keywords: "cot tuy chinh thuoc tinh field",
        icon: SlidersHorizontal,
        closeOnSelect: true,
        onSelect: onOpenCustomFields,
      },
    ];

    if (hasActiveView) {
      viewItems.push({
        id: "columns",
        section: "view",
        label: "Ẩn / Hiện cột",
        keywords: "cot hien thi bang columns",
        icon: Columns3,
        hint: String(visibleColumnCount),
        closeOnSelect: true,
        onSelect: onOpenColumns,
      });
    }

    viewItems.push({
      id: "toggle-archived",
      section: "view",
      label: "Hiện mục lưu trữ",
      keywords: "luu tru an hien archive",
      icon: Archive,
      isToggle: true,
      checked: showArchived,
      closeOnSelect: false,
      onSelect: onToggleArchived,
    });

    groups.push({ key: "view", items: viewItems });

    return groups;
  }, [
    isTimelineView,
    copiedFull,
    loadingCopyFull,
    listId,
    hasActiveView,
    visibleColumnCount,
    showArchived,
    onCopyFull,
    onPreviewProgress,
    onOpenAiStructure,
    onOpenAiProgress,
    onOpenImport,
    onToggleGroupInput,
    onOpenCustomFields,
    onOpenColumns,
    onToggleArchived,
  ]);

  const normalizedQuery = normalizeText(query);

  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return sections;
    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          const hay = normalizeText(`${item.label} ${item.keywords ?? ""}`);
          return hay.includes(normalizedQuery);
        }),
      }))
      .filter((section) => section.items.length > 0);
  }, [sections, normalizedQuery]);

  const flatItems = useMemo(
    () => filteredSections.flatMap((s) => s.items),
    [filteredSections]
  );

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());

    function handlePointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function executeItem(item: MenuActionItem) {
    if (item.disabled) return;
    if (item.onSelect) item.onSelect();
    if (item.closeOnSelect !== false) {
      setOpen(false);
      setQuery("");
    }
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (flatItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (!target) return;
      if (target.href) {
        const a = document.createElement("a");
        a.href = target.href;
        a.click();
        setOpen(false);
        setQuery("");
      } else {
        executeItem(target);
      }
    }
  }

  const formattedUpdated = formatUpdatedDate(lastUpdatedAt);
  let runningIdx = -1;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => {
            if (v) setQuery("");
            return !v;
          });
        }}
        aria-label="Tùy chọn"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Tùy chọn"
        className={`ios-press inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
          open
            ? "border-[#007aff]/40 bg-black/[0.06] dark:bg-white/[0.12] text-[#1d1d1f] dark:text-[#e3e3e3]"
            : "border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#242528] text-[#48484a] dark:text-[#c7c9ce] shadow-xs hover:bg-[#f5f5f7] dark:hover:bg-white/[0.1]"
        }`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Tùy chọn bảng"
          className="absolute right-0 top-full z-40 mt-2 w-[276px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#202124] shadow-[0_12px_36px_rgba(0,0,0,0.14)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.6)]"
        >
          {/* Search box */}
          <div className="p-2 pb-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Tìm kiếm hành động..."
                className="w-full rounded-lg border border-black/[0.1] dark:border-white/[0.14] bg-[#f5f5f7] dark:bg-[#17181a] py-1.5 pl-8 pr-2.5 text-xs text-[#1d1d1f] dark:text-[#e3e3e3] placeholder:text-[#86868b] focus:border-[#007aff] focus:outline-none focus:ring-2 focus:ring-[#007aff]/40"
              />
            </div>
          </div>

          {/* Action groups */}
          <div className="max-h-[68vh] overflow-y-auto px-1.5 pb-1.5">
            {filteredSections.map((section, sIdx) => (
              <div key={section.key}>
                {sIdx > 0 && (
                  <div className="my-1.5 h-px bg-black/[0.07] dark:bg-white/[0.09]" />
                )}
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    runningIdx++;
                    const idx = runningIdx;
                    const isHighlighted = idx === activeIndex;
                    const Icon = item.icon;
                    const rowClass = `flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                      item.disabled
                        ? "opacity-50 cursor-not-allowed"
                        : "cursor-pointer"
                    } ${
                      isHighlighted
                        ? "bg-black/[0.06] dark:bg-white/[0.1] text-[#1d1d1f] dark:text-[#f1f1f3]"
                        : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    }`;

                    const content = (
                      <>
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className="h-4 w-4 shrink-0 text-[#6e6e73] dark:text-[#9aa0a6]"
                            style={
                              item.iconColor
                                ? { color: item.iconColor }
                                : undefined
                            }
                          />
                          <span className="truncate font-normal">
                            {item.label}
                          </span>
                        </span>
                        {item.isToggle ? (
                          <span
                            aria-hidden
                            className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                              item.checked
                                ? "bg-[#007aff]"
                                : "bg-black/[0.18] dark:bg-white/[0.22]"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                item.checked
                                  ? "translate-x-[15px]"
                                  : "translate-x-[2px]"
                              }`}
                            />
                          </span>
                        ) : item.hint ? (
                          <span className="shrink-0 rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-[#6e6e73] dark:text-[#9aa0a6] tabular-nums">
                            {item.hint}
                          </span>
                        ) : null}
                      </>
                    );

                    if (item.href) {
                      return (
                        <a
                          key={item.id}
                          role="menuitem"
                          href={item.href}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            setOpen(false);
                            setQuery("");
                          }}
                          className={rowClass}
                        >
                          {content}
                        </a>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        role={item.isToggle ? "menuitemcheckbox" : "menuitem"}
                        aria-checked={item.isToggle ? item.checked : undefined}
                        type="button"
                        disabled={item.disabled}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeItem(item)}
                        className={rowClass}
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {filteredSections.length === 0 && (
              <p className="px-3 py-5 text-center text-xs text-[#86868b]">
                Không tìm thấy hành động phù hợp.
              </p>
            )}
          </div>

          {/* Footer metadata */}
          <div className="border-t border-black/[0.07] dark:border-white/[0.09] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#6e6e73] dark:text-[#9aa0a6]">
            <div className="font-medium text-[#48484a] dark:text-[#b0b5bc] tabular-nums">
              {totalTasks} mục · {completionPercent}% hoàn thành
            </div>
            {formattedUpdated && (
              <div className="text-[10.5px] opacity-80">
                Cập nhật gần nhất: {formattedUpdated}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
