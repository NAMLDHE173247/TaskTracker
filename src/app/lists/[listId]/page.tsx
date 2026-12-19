"use client";

import { use } from "react";
import { AppShell } from "@/components/AppShell";
import { ListTasksView } from "@/components/ListTasksView";

export default function ListPage({
  params,
}: {
  params: Promise<{ listId: string }>;
}) {
  const { listId } = use(params);

  return (
    <AppShell>
      {({ workspaces, lists, masteryLevels, refreshShell }) => (
        <ListTasksView
          listId={listId}
          workspaces={workspaces}
          lists={lists}
          masteryLevels={masteryLevels}
          onShellRefresh={refreshShell}
        />
      )}
    </AppShell>
  );
}
