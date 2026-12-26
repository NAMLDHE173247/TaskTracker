"use client";

import { preload } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Moon, PanelLeftOpen, Sun, X } from "lucide-react";
import type { ListDTO, MasteryLevelDTO, WorkspaceDTO } from "@/types/tracker";
import { Sidebar } from "./Sidebar";
import { useTheme } from "./ThemeProvider";
import {
  ShellContext,
  type ShellContextData,
  type TodaySummary,
} from "./ShellContext";

export type { ShellContextData };

export function AppShell({
  children,
}: {
  children: React.ReactNode | ((ctx: ShellContextData) => React.ReactNode);
}) {
  preload("/api/shell", { as: "fetch", crossOrigin: "anonymous" });
  const summaryRevision = useRef(0);
  const [workspaces, setWorkspaces] = useState<WorkspaceDTO[]>([]);
  const [lists, setLists] = useState<ListDTO[]>([]);
  const [masteryLevels, setMasteryLevels] = useState<MasteryLevelDTO[]>([]);
  const [todaySummary, updateSummary] = useState<TodaySummary | null>(null);
  const [shellLoading, setShellLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    try {
      if (localStorage.getItem("tasktracker-sidebar-collapsed") === "true") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("tasktracker-sidebar-collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setTodaySummary = useCallback<ShellContextData["setTodaySummary"]>((value) => {
    summaryRevision.current++;
    updateSummary(value);
  }, []);

  const loadShell = useCallback(async () => {
    const revision = summaryRevision.current;
    try {
      const res = await fetch("/api/shell");
      if (res.ok) {
        const d = await res.json();
        setWorkspaces(d.workspaces || []);
        setLists(d.lists || []);
        setMasteryLevels(d.masteryLevels || []);
        if (revision === summaryRevision.current) updateSummary(d.todaySummary || null);
      }
    } catch {
      // Ignore transient load failures
    } finally {
      setShellLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShell();
  }, [loadShell]);

  const ctxValue = useMemo<ShellContextData>(
    () => ({
      workspaces,
      lists,
      masteryLevels,
      todaySummary,
      shellLoading,
      setTodaySummary,
      refreshShell: loadShell,
    }),
    [workspaces, lists, masteryLevels, todaySummary, shellLoading, loadShell, setTodaySummary]
  );

  return (
    <ShellContext.Provider value={ctxValue}>
      <div className="flex h-screen overflow-hidden">
        {/* Desktop Sidebar (never unmounts across workspace routes) */}
        <div
          className={`hidden md:flex h-full transition-all duration-200 overflow-hidden ${
            sidebarCollapsed ? "w-0 opacity-0 pointer-events-none" : "w-64 opacity-100"
          }`}
        >
          <Sidebar
            workspaces={workspaces}
            lists={lists}
            todaySummary={todaySummary}
            onRefresh={loadShell}
            onCollapse={toggleSidebarCollapsed}
          />
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/30 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 flex h-full">
              <Sidebar
                workspaces={workspaces}
                lists={lists}
                todaySummary={todaySummary}
                onRefresh={loadShell}
                onNavigate={() => setMobileOpen(false)}
              />
              <button
                onClick={() => setMobileOpen(false)}
                className="m-3 h-9 w-9 flex items-center justify-center rounded-full bg-white/90 dark:bg-[#282a2c] text-[#1d1d1f] dark:text-[#e3e3e3] shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <div className="flex md:hidden items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] mac-glass sticky top-0 z-20">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 bg-black/[0.05] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#e3e3e3]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#e3e3e3]">
              TaskTracker
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 bg-black/[0.05] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#e3e3e3]"
              title={theme === "dark" ? "Chế độ ban ngày" : "Chế độ ban đêm"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex-1 w-full px-3 py-2.5 md:px-5 md:py-3 flex items-start gap-2">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title="Mở thanh bên"
                className="ios-press hidden md:flex shrink-0 mt-1 rounded-xl border border-black/15 dark:border-white/20 bg-white/80 dark:bg-[#282a2c] p-1.5 text-[#5f6368] dark:text-[#e3e3e3] hover:bg-black/[0.05] dark:hover:bg-white/[0.1] shadow-xs"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <div className="flex-1 min-w-0">
              {typeof children === "function" ? children(ctxValue) : children}
            </div>
          </div>
        </main>
      </div>
    </ShellContext.Provider>
  );
}
