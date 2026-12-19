export interface ChecklistProgress {
  completed: number;
  total: number;
  percent: number;
}

export function computeChecklistProgress(
  items: Array<{ isCompleted: boolean }> | undefined | null
): ChecklistProgress {
  if (!items || items.length === 0) {
    return { completed: 0, total: 0, percent: 0 };
  }
  const completed = items.filter((item) => item.isCompleted).length;
  const total = items.length;
  const percent = Math.round((completed / total) * 100);
  return { completed, total, percent };
}
