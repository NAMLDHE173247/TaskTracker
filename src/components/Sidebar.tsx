"use client";

import { HelpTip } from "./HelpTip";

import dynamic from "next/dynamic";
import { LoadingPanel } from "./LoadingPanel";
import { prefetchListBundle } from "@/lib/list-bundle-cache";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  BookMarked,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FolderPlus,
  LogOut,
  Moon,
  PanelLeftClose,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Table2,
  Trash2,
} from "lucide-react";
import type { ListDTO, WorkspaceDTO } from "@/types/tracker";
import { useTheme } from "./ThemeProvider";

const WorkspaceModal = dynamic(() => import("./WorkspaceModal").then((m) => m.WorkspaceModal), { loading: LoadingPanel });
const ListModal = dynamic(() => import("./ListModal").then((m) => m.ListModal), { loading: LoadingPanel });
const StatusManagerModal = dynamic(() => import("./StatusManagerModal").then((m) => m.StatusManagerModal), { loading: LoadingPanel });
const SystemSettingsModal = dynamic(() => import("./SystemSettingsModal").then((m) => m.SystemSettingsModal), { loading: LoadingPanel });

export function Sidebar({
  workspaces,
  lists,
  todaySummary,
  onRefresh,
  onNavigate,
  onCollapse,
}: {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  todaySummary?: { completedCount: number; totalCount: number } | null;
  onRefresh: () => void;
  onNavigate?: () => void;
  onCollapse?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showArchived, setShowArchived] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showSystemSettings, setShowSystemSettings] = useState(false);
  const [listModalWs, setListModalWs] = useState<WorkspaceDTO | null>(null);
  const [statusModalWs, setStatusModalWs] = useState<WorkspaceDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "workspace"; item: WorkspaceDTO }
    | { kind: "list"; item: ListDTO }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const activeWorkspaces = workspaces.filter((w) => !w.isArchived);
  const archivedWorkspaces = workspaces.filter((w) => w.isArchived);

  function isExpanded(wsId: string) {
    return expanded[wsId] ?? true;
  }

  async function handleArchiveWorkspace(ws: WorkspaceDTO) {
    const endpoint = ws.isArchived
      ? `/api/workspaces/${ws._id}/restore`
      : `/api/workspaces/${ws._id}`;
    await fetch(endpoint, { method: ws.isArchived ? "POST" : "DELETE" });
    onRefresh();
  }

  async function handleArchiveList(list: ListDTO) {
    const endpoint = list.isArchived
      ? `/api/lists/${list._id}/restore`
      : `/api/lists/${list._id}`;
    await fetch(endpoint, { method: list.isArchived ? "POST" : "DELETE" });
    onRefresh();
  }

  async function confirmDelete(permanent: boolean) {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const qs = permanent ? "?permanent=true" : "";
      if (deleteTarget.kind === "workspace") {
        await fetch(`/api/workspaces/${deleteTarget.item._id}${qs}`, {
          method: "DELETE",
        });
        const wsListIds = lists
          .filter((l) => l.workspaceId === deleteTarget.item._id)
          .map((l) => `/lists/${l._id}`);
        if (wsListIds.includes(pathname)) {
          router.push("/daily");
        }
      } else {
        await fetch(`/api/lists/${deleteTarget.item._id}${qs}`, {
          method: "DELETE",
        });
        if (pathname === `/lists/${deleteTarget.item._id}`) {
          router.push("/daily");
        }
      }
      setDeleteTarget(null);
      onRefresh();
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col mac-glass border-r border-black/[0.07] dark:border-white/[0.08]">
      {/* macOS Title Bar Accent */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-[#1d1d1f] dark:text-[#e3e3e3]">
            TaskTracker
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setShowWorkspaceModal(true)}
            title="Tạo Workspace mới"
            className="ios-press rounded-lg p-1.5 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="Thu gọn thanh bên"
              className="ios-press hidden md:flex rounded-lg p-1.5 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Primary Navigation */}
      <div className="px-3 pt-3 pb-2 space-y-1">
        <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#86868b] dark:text-[#9aa0a6]">
          Tổng quan
        </p>
        <Link
          href="/daily"
          onClick={onNavigate}
          className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
            pathname === "/daily" || pathname === "/"
              ? "bg-[#007aff] text-white shadow-sm"
              : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <CalendarCheck className="h-4 w-4" />
            Daily Tasks
          </span>
          {todaySummary && todaySummary.totalCount > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                pathname === "/daily" || pathname === "/"
                  ? "bg-white/25 text-white"
                  : "bg-black/[0.06] dark:bg-white/[0.1] text-[#6e6e73] dark:text-[#9aa0a6]"
              }`}
            >
              {todaySummary.completedCount}/{todaySummary.totalCount}
            </span>
          )}
        </Link>

        <Link
          href="/sessions"
          onClick={onNavigate}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            pathname.startsWith("/sessions")
              ? "bg-[#007aff] text-white shadow-sm"
              : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          }`}
        >
          <BookMarked className="h-4 w-4" />
          Nhật ký buổi học
        </Link>

        <Link
          href="/prompts"
          onClick={onNavigate}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            pathname.startsWith("/prompts")
              ? "bg-[#007aff] text-white shadow-sm"
              : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Prompt Learn
        </Link>

        <Link
          href="/guide"
          onClick={onNavigate}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            pathname.startsWith("/guide")
              ? "bg-[#007aff] text-white shadow-sm"
              : "text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Cách sử dụng
        </Link>
      </div>

      {/* Workspaces & Lists */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
        <div className="flex items-center justify-between px-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b] dark:text-[#9aa0a6]">
            Workspaces
            <HelpTip label="Workspace và List">Tạo Workspace cho một lĩnh vực, rồi nhấn dấu cộng cạnh tên để thêm List. Chọn kiểu bảng để theo dõi tiến độ hoặc kiểu lịch để quản lý việc lặp lại.</HelpTip>
          </p>
          <div className="flex items-center gap-1.5">
            {activeWorkspaces.length > 0 && (() => {
              const anyExpanded = activeWorkspaces.some((ws) => isExpanded(ws._id));
              return (
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    for (const ws of activeWorkspaces) {
                      next[ws._id] = !anyExpanded;
                    }
                    setExpanded(next);
                  }}
                  title={anyExpanded ? "Thu gọn tất cả workspace" : "Mở rộng tất cả workspace"}
                  aria-label={anyExpanded ? "Thu gọn tất cả workspace" : "Mở rộng tất cả workspace"}
                  className="rounded-md p-1 text-[#86868b] dark:text-[#9aa0a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white transition"
                >
                  {anyExpanded ? (
                    <ChevronsDownUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                  )}
                </button>
              );
            })()}
            <button
              onClick={() => setShowWorkspaceModal(true)}
              className="text-[11px] font-medium text-[#007aff] dark:text-[#60a5fa] hover:underline"
            >
              + Mới
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {activeWorkspaces.map((ws) => {
            const wsLists = lists.filter(
              (l) => l.workspaceId === ws._id && !l.isArchived
            );
            const open = isExpanded(ws._id);

            return (
              <div key={ws._id} className="space-y-0.5">
                <div className="group flex items-center justify-between rounded-xl px-2 py-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [ws._id]: !open }))
                    }
                    className="flex flex-1 items-center gap-2 text-left min-w-0"
                  >
                    {open ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[#86868b] dark:text-[#9aa0a6] shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[#86868b] dark:text-[#9aa0a6] shrink-0" />
                    )}
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ws.color }}
                    />
                    <span className="truncate text-sm font-medium text-[#1d1d1f] dark:text-[#e3e3e3]">
                      {ws.name}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 opacity-45 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => setListModalWs(ws)}
                      title="Thêm List"
                      className="rounded-lg p-1 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setStatusModalWs(ws)}
                      title="Quản lý trạng thái"
                      className="rounded-lg p-1 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        setDeleteTarget({ kind: "workspace", item: ws })
                      }
                      title="Xóa hoặc lưu trữ Workspace"
                      className="rounded-lg p-1 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="ml-5 space-y-0.5 border-l border-black/[0.06] dark:border-white/[0.08] pl-2.5">
                    {wsLists.map((list) => {
                      const active = pathname === `/lists/${list._id}`;
                      return (
                        <div
                          key={list._id}
                          className="group flex items-center justify-between"
                        >
                          <Link
                            href={`/lists/${list._id}`}
                            onClick={onNavigate}
                            onMouseEnter={() => {
                              if (list.defaultView !== "daily") {
                                prefetchListBundle(list._id);
                              }
                            }}
                            onFocus={() => {
                              if (list.defaultView !== "daily") {
                                prefetchListBundle(list._id);
                              }
                            }}
                            className={`flex flex-1 items-center gap-2 rounded-xl px-2.5 py-1.5 text-[13px] transition min-w-0 ${
                              active
                                ? "bg-black/[0.07] dark:bg-white/[0.1] font-semibold text-[#1d1d1f] dark:text-white"
                                : "text-[#48484a] dark:text-[#b0b5bc] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                            }`}
                          >
                            {list.defaultView === "daily" ? (
                              <CalendarCheck className="h-3.5 w-3.5 text-[#86868b] dark:text-[#9aa0a6] shrink-0" />
                            ) : (
                              <Table2 className="h-3.5 w-3.5 text-[#86868b] dark:text-[#9aa0a6] shrink-0" />
                            )}
                            <span className="truncate">{list.name}</span>
                          </Link>
                          <button
                            onClick={() =>
                              setDeleteTarget({ kind: "list", item: list })
                            }
                            title="Xóa hoặc lưu trữ List"
                            className="opacity-35 group-hover:opacity-100 rounded-lg p-1 text-[#86868b] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    {wsLists.length === 0 && (
                      <button
                        onClick={() => setListModalWs(ws)}
                        className="w-full text-left rounded-xl px-2.5 py-1 text-xs text-[#86868b] hover:text-[#007aff] dark:hover:text-[#60a5fa]"
                      >
                        + Tạo List đầu tiên
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {(archivedWorkspaces.length > 0 ||
          lists.some((l) => l.isArchived)) && (
          <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
            <button
              onClick={() => setShowArchived((v) => !v)}
              className="flex w-full items-center justify-between px-2.5 py-1 text-xs text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white"
            >
              <span className="flex items-center gap-1.5">
                <Archive className="h-3.5 w-3.5" />
                Đã lưu trữ
              </span>
              <span>{showArchived ? "Ẩn" : "Hiện"}</span>
            </button>

            {showArchived && (
              <div className="mt-1 space-y-1 px-2">
                {archivedWorkspaces.map((ws) => (
                  <div
                    key={ws._id}
                    className="flex items-center justify-between rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#6e6e73] dark:text-[#9aa0a6]"
                  >
                    <span className="truncate">{ws.name} (WS)</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleArchiveWorkspace(ws)}
                        title="Khôi phục"
                        className="text-[#007aff] dark:text-[#60a5fa] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() =>
                          setDeleteTarget({ kind: "workspace", item: ws })
                        }
                        title="Xóa vĩnh viễn"
                        className="text-[#ff3b30] hover:opacity-80"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {lists
                  .filter((l) => l.isArchived)
                  .map((l) => (
                    <div
                      key={l._id}
                      className="flex items-center justify-between rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#6e6e73] dark:text-[#9aa0a6]"
                    >
                      <span className="truncate">{l.name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleArchiveList(l)}
                          title="Khôi phục"
                          className="text-[#007aff] dark:text-[#60a5fa] hover:underline"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteTarget({ kind: "list", item: l })
                          }
                          title="Xóa vĩnh viễn"
                          className="text-[#ff3b30] hover:opacity-80"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Footer Controls */}
      <div className="border-t border-black/[0.06] dark:border-white/[0.08] p-3 flex items-center justify-between gap-2">
        <a
          href="/api/export/json"
          className="ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] px-3 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/[0.09] dark:hover:bg-white/[0.12]"
        >
          <Download className="h-3.5 w-3.5" />
          Backup
        </a>
        <button
          type="button"
          onClick={() => setShowSystemSettings(true)}
          title="Cài đặt hệ thống"
          aria-label="Cài đặt hệ thống"
          className="ios-press rounded-xl bg-black/[0.05] dark:bg-white/[0.07] p-2 text-[#6e6e73] dark:text-[#e3e3e3] hover:bg-black/[0.09] dark:hover:bg-white/[0.12]"
        >
          <Settings className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Chế độ ban ngày" : "Chế độ ban đêm"}
          className="ios-press rounded-xl bg-black/[0.05] dark:bg-white/[0.07] p-2 text-[#6e6e73] dark:text-[#e3e3e3] hover:bg-black/[0.09] dark:hover:bg-white/[0.12]"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
        <button
          onClick={handleLogout}
          title="Đăng xuất"
          className="ios-press rounded-xl bg-black/[0.05] dark:bg-white/[0.07] p-2 text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {showWorkspaceModal && (
        <WorkspaceModal
          onClose={() => setShowWorkspaceModal(false)}
          onCreated={onRefresh}
        />
      )}

      {listModalWs && (
        <ListModal
          workspaceId={listModalWs._id}
          workspaceName={listModalWs.name}
          onClose={() => setListModalWs(null)}
          onCreated={onRefresh}
        />
      )}

      {statusModalWs && (
        <StatusManagerModal
          workspace={statusModalWs}
          onClose={() => setStatusModalWs(null)}
          onUpdated={onRefresh}
        />
      )}

      {showSystemSettings && (
        <SystemSettingsModal
          onClose={() => setShowSystemSettings(false)}
          onLogout={handleLogout}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm mac-card rounded-3xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
                {deleteTarget.kind === "workspace"
                  ? `Xóa Workspace "${deleteTarget.item.name}"?`
                  : `Xóa List "${deleteTarget.item.name}"?`}
              </h3>
              <p className="text-xs text-[#6e6e73] dark:text-[#9aa0a6] mt-1">
                Chọn <strong>Lưu trữ</strong> để ẩn đi mà vẫn giữ toàn bộ lịch sử học tập, hoặc <strong>Xóa vĩnh viễn</strong> để xóa hẳn khỏi cơ sở dữ liệu.
              </p>
            </div>

            <div className="space-y-2">
              {!deleteTarget.item.isArchived && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => confirmDelete(false)}
                  className="ios-press w-full rounded-xl bg-[#f5f5f7] dark:bg-white/10 px-4 py-2.5 text-xs font-semibold text-[#1d1d1f] dark:text-[#e3e3e3] hover:bg-black/10 dark:hover:bg-white/15 disabled:opacity-50"
                >
                  Lưu trữ (ẩn đi, giữ lịch sử)
                </button>
              )}
              <button
                type="button"
                disabled={deleting}
                onClick={() => confirmDelete(true)}
                className="ios-press w-full rounded-xl bg-[#ff3b30] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#e0352b] disabled:opacity-50"
              >
                {deleting ? "Đang xóa..." : "Xóa vĩnh viễn khỏi Database"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="ios-press w-full rounded-xl px-4 py-2 text-xs font-medium text-[#6e6e73] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
