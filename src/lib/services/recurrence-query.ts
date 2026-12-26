// Avoid expanding every one-off import into every day of unrelated months.
export function activeRulesInRange(start: string, end: string) {
  return {
    isActive: true,
    startDate: { $lte: end },
    $or: [
      { frequency: "once" as const, startDate: { $gte: start } },
      { frequency: { $ne: "once" as const }, $or: [{ endDate: null }, { endDate: "" }, { endDate: { $gte: start } }] },
    ],
  };
}
