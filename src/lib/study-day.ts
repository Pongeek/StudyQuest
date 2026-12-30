/**
 * Which calendar day a study session counts for.
 *
 * Streaks compare calendar days. The server runs in UTC, so using its date
 * made the study day roll over at midnight UTC instead of the student's
 * midnight. The browser stores its time zone in a cookie (TimezoneCookie) and
 * the server resolves the day from it, falling back to UTC when absent.
 */
export const TIMEZONE_COOKIE = "sq-tz";

/** YYYY-MM-DD of `now` in `timeZone`; UTC when the zone is missing or invalid. */
export function studyDayIn(timeZone: string | null | undefined, now: Date = new Date()): string {
  const utcDay = now.toISOString().slice(0, 10);
  if (!timeZone) return utcDay;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return utcDay; // RangeError: not a real time zone
  }
}

/** The calendar day before a YYYY-MM-DD day. */
export function previousDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** Later of two days, so changing time zone never moves last_study_date back. */
export function laterDay(a: string | null | undefined, b: string): string {
  return a && a > b ? a : b;
}
