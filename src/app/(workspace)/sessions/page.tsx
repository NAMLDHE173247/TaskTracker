"use client";

import { SessionsView } from "@/components/SessionsView";
import { useShell } from "@/components/ShellContext";

export default function SessionsPage() {
  const { workspaces, lists, masteryLevels } = useShell();

  return (
    <SessionsView
      workspaces={workspaces}
      lists={lists}
      masteryLevels={masteryLevels}
    />
  );
}
