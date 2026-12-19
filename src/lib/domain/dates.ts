const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseDateToUtcMidnight(dateStr: string): Date {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid calendar date string: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUtcDateToString(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(timeZone = "Asia/Ho_Chi_Minh"): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const dt = parseDateToUtcMidnight(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcDateToString(dt);
}

export function diffDays(fromDate: string, toDate: string): number {
  const a = parseDateToUtcMidnight(fromDate).getTime();
  const b = parseDateToUtcMidnight(toDate).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function getWeekdayFromDateString(dateStr: string): number {
  return parseDateToUtcMidnight(dateStr).getUTCDay();
}

export function compareDateStrings(a: string, b: string): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function slugify(input: string): string {
  const normalized = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "item";
}
