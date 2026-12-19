import {
  diffDays,
  getWeekdayFromDateString,
  isValidDateString,
} from "@/lib/domain/dates";

export interface RecurrenceRuleLike {
  frequency: "daily" | "weekly" | "once";
  interval: number;
  daysOfWeek?: number[];
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
}

export function doesRuleMatchDate(
  rule: RecurrenceRuleLike,
  dateStr: string
): boolean {
  if (!rule.isActive) return false;
  if (!isValidDateString(dateStr) || !isValidDateString(rule.startDate)) {
    return false;
  }
  if (dateStr < rule.startDate) return false;
  if (rule.endDate) {
    if (!isValidDateString(rule.endDate)) return false;
    if (dateStr > rule.endDate) return false;
  }

  const interval = Math.max(1, rule.interval || 1);

  if (rule.frequency === "once") {
    return dateStr === rule.startDate;
  }

  const days = diffDays(rule.startDate, dateStr);
  if (days < 0) return false;

  if (rule.frequency === "daily") {
    return days % interval === 0;
  }

  if (rule.frequency === "weekly") {
    const allowedDays = rule.daysOfWeek ?? [];
    if (allowedDays.length === 0) return false;
    const weekday = getWeekdayFromDateString(dateStr);
    if (!allowedDays.includes(weekday)) return false;

    const startWeekday = getWeekdayFromDateString(rule.startDate);
    const weekStartOffset = days + startWeekday;
    const weeksElapsed = Math.floor(weekStartOffset / 7);
    return weeksElapsed % interval === 0;
  }

  return false;
}
