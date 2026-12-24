// Repeating calendar events. A repeating event is saved once; its dates are worked out here
// whenever the calendar is asked for a range. Dates are "YYYY-MM-DD" text throughout.

export const REPEATS = ["none", "weekly", "fortnightly", "monthly", "yearly"] as const;
export type Repeat = (typeof REPEATS)[number];

// For yearly events with no end date.
export const NO_END = "9999-12-31";

// A series can't run longer than this (weekly, fortnightly and monthly need an end date).
const MAX_SERIES_DAYS = 2 * 366;
// Safety limit on the dates worked out for one event in one request.
const MAX_DATES = 800;

function toUtc(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(key: string, days: number) {
  const date = toUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toKey(date);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86400000);
}

// The n-th date of a series starting on `start` (n = 0 is the first), or null when that
// month or year has no such day (the 31st, or 29 February): those are skipped, not moved.
function nthStart(start: string, repeat: Repeat, n: number): string | null {
  if (repeat === "weekly") return addDays(start, 7 * n);
  if (repeat === "fortnightly") return addDays(start, 14 * n);
  const [y, m, d] = start.split("-").map(Number);
  const year = repeat === "yearly" ? y + n : y + Math.floor((m - 1 + n) / 12);
  const month = repeat === "yearly" ? m : ((m - 1 + n) % 12) + 1;
  const date = new Date(Date.UTC(year, month - 1, d));
  if (date.getUTCMonth() !== month - 1) return null; // rolled into the next month
  return toKey(date);
}

type SeriesFields = {
  startDate: string;
  endDate: string;
  repeat?: string | null;
  repeatUntil?: string | null;
  skipDates?: string[] | null;
};

// The dates (start and end of each) of an event that overlap from..to, skipped dates left out.
// An event that doesn't repeat gives itself.
export function occurrences(event: SeriesFields, from: string, to: string) {
  const repeat = (event.repeat || "none") as Repeat;
  if (repeat === "none") {
    return event.startDate <= to && event.endDate >= from ? [{ startDate: event.startDate, endDate: event.endDate }] : [];
  }
  const length = daysBetween(event.startDate, event.endDate);
  const until = event.repeatUntil || NO_END;
  const skip = new Set(event.skipDates ?? []);
  const found: { startDate: string; endDate: string }[] = [];

  // Jump close to `from` for weekly series instead of walking from the first date.
  let n = 0;
  const step = repeat === "weekly" ? 7 : repeat === "fortnightly" ? 14 : 0;
  if (step) n = Math.max(0, Math.floor((daysBetween(event.startDate, from) - length) / step));
  else if (repeat === "monthly") n = Math.max(0, Math.floor(daysBetween(event.startDate, from) / 31) - 1);
  else n = Math.max(0, toUtc(from).getUTCFullYear() - toUtc(event.startDate).getUTCFullYear() - 1);

  for (let tries = 0; tries < MAX_DATES; tries++, n++) {
    const start = nthStart(event.startDate, repeat, n);
    if (start === null) continue;
    if (start > to || start > until) break;
    const end = addDays(start, length);
    if (end >= from && !skip.has(start)) found.push({ startDate: start, endDate: end });
  }
  return found;
}

// The last day any date of the series can reach; saved as `lastDate` so a range query finds it.
export function seriesLastDate(event: SeriesFields) {
  const repeat = (event.repeat || "none") as Repeat;
  if (repeat === "none") return event.endDate;
  if (!event.repeatUntil) return NO_END;
  return addDays(event.repeatUntil, daysBetween(event.startDate, event.endDate));
}

// Checks a series makes sense. Returns an error message, or "" when it is fine.
export function repeatProblem(event: SeriesFields) {
  const repeat = (event.repeat || "none") as Repeat;
  if (repeat === "none") return "";
  if (!event.repeatUntil && repeat !== "yearly") return "Choose the date the event stops repeating.";
  if (event.repeatUntil) {
    if (event.repeatUntil < event.startDate) return "The repeat end date can't be before the first date.";
    if (daysBetween(event.startDate, event.repeatUntil) > MAX_SERIES_DAYS) {
      return "A repeating event can run for at most two years. Add it again after that.";
    }
  }
  const length = daysBetween(event.startDate, event.endDate) + 1;
  const gap = { weekly: 7, fortnightly: 14, monthly: 28, yearly: 365 }[repeat];
  if (length > gap) return "The event is longer than the time between its dates, so they would overlap.";
  return "";
}

// True when `date` is one of the series' own start dates (skipped ones count as not).
export function isOccurrence(event: SeriesFields, date: string) {
  return occurrences(event, date, date).some((o) => o.startDate === date);
}
