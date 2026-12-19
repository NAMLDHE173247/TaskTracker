"use client";

import { AppShell } from "@/components/AppShell";
import { DailyBoard } from "@/components/DailyBoard";

export default function DailyPage() {
  return (
    <AppShell>
      {({ workspaces, lists, masteryLevels, refreshShell }) => (
        <DailyBoard
          workspaces={workspaces}
          lists={lists}
          masteryLevels={masteryLevels}
          onShellRefresh={refreshShell}
        />
      )}
    </AppShell>
  );
}
