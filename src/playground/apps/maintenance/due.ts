// Pure scheduling logic shared by the UI and the reminder cron. Dates are "YYYY-MM-DD" strings
// (calendar days, no time zone), computed in UTC to avoid DST issues.

export const INTERVAL_UNITS = ["day", "week", "month", "year"] as const;
export type IntervalUnit = (typeof INTERVAL_UNITS)[number];
export type DueState = "ok" | "soon" | "due" | "overdue";
export type NotifyStage = "soon" | "due" | "overdue";

export type Schedule = {
  last_done_at: string;
  interval_value: number;
  interval_unit: IntervalUnit;
  remind_days_before: number;
};

const DAY_MS = 86_400_000;
export const OVERDUE_REPEAT_DAYS = 7;

function parse(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m: m - 1, d };
}

function fmt(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

/** Adds an interval; month/year steps clamp to the end of month (31 Jan + 1 month = 28/29 Feb). */
export function addInterval(date: string, value: number, unit: IntervalUnit): string {
  const { y, m, d } = parse(date);
  if (unit === "day" || unit === "week") {
    return fmt(Date.UTC(y, m, d) + value * (unit === "week" ? 7 : 1) * DAY_MS);
  }
  const totalMonths = m + value * (unit === "year" ? 12 : 1);
  const ty = y + Math.floor(totalMonths / 12);
  const tm = ((totalMonths % 12) + 12) % 12;
  return fmt(Date.UTC(ty, tm, Math.min(d, daysInMonth(ty, tm))));
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: string, b: string) {
  const pa = parse(a);
  const pb = parse(b);
  return Math.round((Date.UTC(pb.y, pb.m, pb.d) - Date.UTC(pa.y, pa.m, pa.d)) / DAY_MS);
}

/** Today's calendar date in the given IANA time zone (defaults to the runtime's). */
export function todayIn(timeZone?: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function getStatus(item: Schedule, today: string) {
  const dueDate = addInterval(item.last_done_at, item.interval_value, item.interval_unit);
  const daysLeft = daysBetween(today, dueDate);
  const total = Math.max(1, daysBetween(item.last_done_at, dueDate));
  const state: DueState =
    daysLeft < 0 ? "overdue" : daysLeft === 0 ? "due" : daysLeft <= item.remind_days_before ? "soon" : "ok";
  const progress = Math.min(1, Math.max(0, daysBetween(item.last_done_at, today) / total));
  return { dueDate, daysLeft, state, progress };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Short human duration: "5 days", "3 mo 9 d", "1 yr 1 mo". */
export function humanDays(days: number) {
  const n = Math.abs(days);
  if (n < 45) return plural(n, "day");
  if (n < 365) {
    const mo = Math.floor(n / 30.44);
    const d = Math.round(n - mo * 30.44);
    return d ? `${mo} mo ${d} d` : `${mo} mo`;
  }
  const yr = Math.floor(n / 365.25);
  const mo = Math.round((n - yr * 365.25) / 30.44);
  return mo ? `${yr} yr ${mo} mo` : plural(yr, "year");
}

export function countdownLabel(daysLeft: number) {
  if (daysLeft === 0) return "due today";
  return daysLeft > 0 ? `in ${humanDays(daysLeft)}` : `overdue ${humanDays(daysLeft)}`;
}

/**
 * Which reminder (if any) to send today. One push when entering the reminder window, one on the
 * due day, one when it becomes overdue and then every OVERDUE_REPEAT_DAYS while still overdue.
 */
export function stageToNotify(
  item: Schedule & { last_notified_stage: NotifyStage | null; last_notified_on: string | null },
  today: string,
): NotifyStage | null {
  const { state } = getStatus(item, today);
  if (state === "ok") return null;
  const last = item.last_notified_stage;
  if (last && item.last_notified_on === today) return null;

  if (state === "soon") return last ? null : "soon";
  if (state === "due") return last === "due" || last === "overdue" ? null : "due";
  if (last !== "overdue") return "overdue";
  return item.last_notified_on && daysBetween(item.last_notified_on, today) >= OVERDUE_REPEAT_DAYS
    ? "overdue"
    : null;
}
