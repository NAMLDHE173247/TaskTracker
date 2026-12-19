"use client";

import { AppShell } from "@/components/AppShell";
import { PromptLearnView } from "@/components/PromptLearnView";

export default function PromptsPage() {
  return (
    <AppShell>
      {({ workspaces, lists }) => (
        <PromptLearnView workspaces={workspaces} lists={lists} />
      )}
    </AppShell>
  );
}
