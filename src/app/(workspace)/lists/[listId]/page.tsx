"use client";

import { use } from "react";
import { ListTasksView } from "@/components/ListTasksView";
import { useShell } from "@/components/ShellContext";

export default function ListPage({
  params,
}: {
  params: Promise<{ listId: string }>;
}) {
  const { listId } = use(params);
  const { workspaces, lists, masteryLevels, refreshShell, setTodaySummary } =
    useShell();

  return (
    <ListTasksView
      listId={listId}
      workspaces={workspaces}
      lists={lists}
      masteryLevels={masteryLevels}
      onShellRefresh={refreshShell}
      onTodaySummaryChange={setTodaySummary}
    />
  );
}
