"use client";

import { useCallback, useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import type { ListDTO, MasteryLevelDTO, WorkspaceDTO } from "@/types/tracker";
import { Sidebar } from "./Sidebar";

export interface ShellContextData {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
  refreshShell: () => void;
}

export function AppShell({
  children,
}: {
  children: (ctx: ShellContextData) => React.ReactNode;
}) {
  const [workspaces, setWorkspaces] = useState<WorkspaceDTO[]>([]);
  const [lists, setLists] = useState<ListDTO[]>([]);
  const [masteryLevels, setMasteryLevels] = useState<MasteryLevelDTO[]>([]);
  const [todaySummary, setTodaySummary] = useState<{
    completedCount: number;
    totalCount: number;
  } | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadShell = useCallback(async () => {
    try {
      const [wsRes, listRes, masteryRes, dailyRes] = await Promise.all([
        fetch("/api/workspaces?includeArchived=true"),
        fetch("/api/lists?includeArchived=true"),
        fetch("/api/mastery-levels"),
        fetch("/api/daily"),
      ]);
      if (wsRes.ok) {
        const d = await wsRes.json();
        setWorkspaces(d.workspaces || []);
      }
      if (listRes.ok) {
        const d = await listRes.json();
        setLists(d.lists || []);
      }
      if (masteryRes.ok) {
        const d = await masteryRes.json();
        setMasteryLevels(d.masteryLevels || []);
      }
      if (dailyRes.ok) {
        const d = await dailyRes.json();
        setTodaySummary(d.summary || null);
      }
    } catch {
      // Ignore transient load failures
    }
  }, []);

  useEffect(() => {
    loadShell();
  }, [loadShell]);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop Sidebar */}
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
          {children({
            workspaces,
            lists,
            masteryLevels,
            refreshShell: loadShell,
          })}
        </div>
      </main>
    </div>
  );
}
