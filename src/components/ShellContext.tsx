"use client";

import { createContext, useContext } from "react";
import type { ListDTO, MasteryLevelDTO, WorkspaceDTO } from "@/types/tracker";

export interface TodaySummary {
  completedCount: number;
  totalCount: number;
}

export interface ShellContextData {
  workspaces: WorkspaceDTO[];
  lists: ListDTO[];
  masteryLevels: MasteryLevelDTO[];
  todaySummary: TodaySummary | null;
  shellLoading: boolean;
  setTodaySummary: React.Dispatch<React.SetStateAction<TodaySummary | null>>;
  refreshShell: () => Promise<void>;
}

export const ShellContext = createContext<ShellContextData | null>(null);

export function useShell(): ShellContextData {
  const ctx = useContext(ShellContext);
  if (!ctx) {
    throw new Error("useShell must be used within AppShell");
  }
  return ctx;
}
