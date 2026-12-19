"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Menu, X } from "lucide-react";
import type { ListDTO, MasteryLevelDTO, WorkspaceDTO } from "@/types/tracker";
import { Sidebar } from "./Sidebar";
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
  const [workspaces, setWorkspaces] = useState<WorkspaceDTO[]>([]);
  const [lists, setLists] = useState<ListDTO[]>([]);
  const [masteryLevels, setMasteryLevels] = useState<MasteryLevelDTO[]>([]);
  const [todaySummary, setTodaySummary] = useState<TodaySummary | null>(null);
  const [shellLoading, setShellLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadShell = useCallback(async () => {
    try {
      const res = await fetch("/api/shell");
      if (res.ok) {
        const d = await res.json();
        setWorkspaces(d.workspaces || []);
        setLists(d.lists || []);
        setMasteryLevels(d.masteryLevels || []);
        setTodaySummary(d.todaySummary || null);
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
    [workspaces, lists, masteryLevels, todaySummary, shellLoading, loadShell]
  );

  return (
    <ShellContext.Provider value={ctxValue}>
      <div className="flex h-screen overflow-hidden">
        {/* Desktop Sidebar (never unmounts across workspace routes) */}
        <div className="hidden md:flex h-full">
          <Sidebar
            workspaces={workspaces}
            lists={lists}
            todaySummary={todaySummary}
            onRefresh={loadShell}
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
                className="m-3 h-9 w-9 flex items-center justify-center rounded-full bg-white/90 text-[#1d1d1f] shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <div className="flex md:hidden items-center justify-between px-4 py-3 border-b border-black/[0.06] mac-glass sticky top-0 z-20">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 bg-black/[0.05] text-[#1d1d1f]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-[#1d1d1f]">
              TaskTracker
            </span>
            <div className="w-8" />
          </div>

          <div className="flex-1 w-full px-4 py-5 md:px-6 lg:px-8">
            {typeof children === "function" ? children(ctxValue) : children}
          </div>
        </main>
      </div>
    </ShellContext.Provider>
  );
}
