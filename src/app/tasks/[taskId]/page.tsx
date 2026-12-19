"use client";

import { use } from "react";
import { AppShell } from "@/components/AppShell";
import { TaskDetailPageView } from "@/components/TaskDetailPageView";

export default function TaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = use(params);

  return (
    <AppShell>
      {({ workspaces, lists, masteryLevels }) => (
        <TaskDetailPageView
          taskId={taskId}
          workspaces={workspaces}
          lists={lists}
          masteryLevels={masteryLevels}
        />
      )}
    </AppShell>
  );
}
