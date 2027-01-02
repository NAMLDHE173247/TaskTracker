"use client";

import { use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AiProgressUpdateModal } from "@/components/AiProgressUpdateModal";
import { invalidateListBundle } from "@/lib/list-bundle-cache";

export default function ListAiProgressPage({
  params,
}: {
  params: Promise<{ listId: string }>;
}) {
  const { listId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskId = searchParams.get("taskId") || undefined;

  return (
    <AiProgressUpdateModal
      listId={listId}
      taskId={taskId}
      variant="page"
      onClose={() => router.push(taskId ? `/tasks/${taskId}` : `/lists/${listId}`)}
      onApplied={() => invalidateListBundle(listId)}
    />
  );
}
