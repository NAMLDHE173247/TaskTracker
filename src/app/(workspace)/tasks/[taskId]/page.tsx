"use client";

import { use } from "react";
import { TaskDetailPageView } from "@/components/TaskDetailPageView";
import { useShell } from "@/components/ShellContext";

export default function TaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = use(params);
  const { workspaces, lists, masteryLevels } = useShell();

  return (
    <TaskDetailPageView
      taskId={taskId}
      workspaces={workspaces}
      lists={lists}
      masteryLevels={masteryLevels}
    />
  );
}
