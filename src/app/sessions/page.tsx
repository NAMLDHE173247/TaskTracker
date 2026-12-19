"use client";

import { AppShell } from "@/components/AppShell";
import { SessionsView } from "@/components/SessionsView";

export default function SessionsPage() {
  return (
    <AppShell>
      {({ workspaces, lists, masteryLevels }) => (
        <SessionsView
          workspaces={workspaces}
          lists={lists}
          masteryLevels={masteryLevels}
        />
      )}
    </AppShell>
  );
}
