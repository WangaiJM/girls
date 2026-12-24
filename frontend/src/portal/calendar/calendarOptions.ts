// Shared by the calendar pages, the dashboard and the website's Upcoming Events.
// Dates are "YYYY-MM-DD" text, the same as the backend stores them.
import type { EventCategory, EventRepeat, SchoolEvent } from "../../api/types";

export const categoryNames: Record<EventCategory, string> = {
  term: "Term dates",
  exam: "Exams",
  meeting: "Meeting",
  sports: "Sports",
  holiday: "Holiday",
  other: "Other",
};

export const categoryOrder: EventCategory[] = ["term", "exam", "meeting", "sports", "holiday", "other"];

export const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A local date as "YYYY-MM-DD".
export function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayKey() {
  return dateKey(new Date());
}

// "2027-01-15" → a local Date at midday (midday avoids daylight-saving edge cases).
function toDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

// The days shown for a month: whole weeks, Monday first, including days from the months either side.
// month is 0–11.
export function monthGrid(year: number, month: number) {
  const daysBefore = (new Date(year, month, 1, 12).getDay() + 6) % 7; // days from Monday to the 1st
  const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
  const weeks = Math.ceil((daysBefore + daysInMonth) / 7);

  const days: { key: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(year, month, 1 - daysBefore + i, 12); // Date rolls over into the next/previous month
    days.push({ key: dateKey(date), day: date.getDate(), inMonth: date.getMonth() === month });
  }
  return days;
}

export function eventsOn(events: SchoolEvent[], key: string) {
  return events.filter((e) => e.startDate <= key && e.endDate >= key);
}

// "Fri 15 Jan 2027"
export function formatDay(key: string) {
  return toDate(key).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

// "Fri 15 Jan 2027, 14:00–16:00" or "Mon 4 Jan – Fri 9 Apr 2027"
export function eventWhen(e: Pick<SchoolEvent, "startDate" | "endDate" | "startTime" | "endTime">) {
  let text = formatDay(e.startDate);
  if (e.endDate !== e.startDate) text += ` – ${formatDay(e.endDate)}`;
  if (e.startTime) text += `, ${e.startTime}${e.endTime ? `–${e.endTime}` : ""}`;
  return text;
}

export const repeatNames: Record<EventRepeat, string> = {
  none: "Does not repeat",
  weekly: "Every week",
  fortnightly: "Every 2 weeks",
  monthly: "Every month",
  yearly: "Every year",
};

// "Repeats every week until Fri 26 Mar 2027", or "" for a one-off event.
export function repeatText(e: Pick<SchoolEvent, "repeat" | "repeatUntil">) {
  if (!e.repeat) return "";
  return `Repeats ${repeatNames[e.repeat].toLowerCase()}${e.repeatUntil ? ` until ${formatDay(e.repeatUntil)}` : ""}`;
}

// "January 2027"
export function monthTitle(year: number, month: number) {
  return new Date(year, month, 1, 12).toLocaleDateString("en-KE", { month: "long", year: "numeric" });
}
