"use client";

import { PromptLearnView } from "@/components/PromptLearnView";
import { useShell } from "@/components/ShellContext";

export default function PromptsPage() {
  const { workspaces, lists } = useShell();

  return <PromptLearnView workspaces={workspaces} lists={lists} />;
}
