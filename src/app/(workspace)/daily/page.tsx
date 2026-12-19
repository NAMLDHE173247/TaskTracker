"use client";

import { DailyBoard } from "@/components/DailyBoard";
import { useShell } from "@/components/ShellContext";

export default function DailyPage() {
  const { workspaces, lists, masteryLevels, refreshShell, setTodaySummary } =
    useShell();

  return (
    <DailyBoard
      workspaces={workspaces}
      lists={lists}
      masteryLevels={masteryLevels}
      onShellRefresh={refreshShell}
      onTodaySummaryChange={setTodaySummary}
    />
  );
}
