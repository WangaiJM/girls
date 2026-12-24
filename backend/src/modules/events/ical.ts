// The school calendar as an iCalendar (.ics) feed, for Google Calendar, iPhones and Outlook.
// Each date of a repeating event is written as its own event, worked out by repeat.ts, so the
// calendar apps show exactly what the portal shows (skipped and changed dates included).
import { addDays } from "./repeat.js";

export type FeedEvent = {
  id: string;
  title: string;
  description?: string;
  category: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  updatedAt?: Date;
};

const DOMAIN = "petalgirlsschool.ac.ke";

// Text values escape backslashes, semicolons, commas and line breaks (RFC 5545 §3.3.11).
function escapeText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Lines longer than 75 bytes are folded: a line break followed by a space.
function fold(line: string) {
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    if (Buffer.byteLength(current + char) > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
    }
    current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (key: string) => key.replace(/-/g, "");

// "20270104T110000Z"
function stamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}

// A Kenyan date and "14:00" time as a moment (Kenya is UTC+3 all year, no daylight saving).
function kenyaTime(key: string, time: string) {
  const [y, m, d] = key.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh - 3, mm));
}

const categoryNames: Record<string, string> = {
  term: "Term dates",
  exam: "Exams",
  meeting: "Meeting",
  sports: "Sports",
  holiday: "Holiday",
  other: "Other",
};

function eventLines(e: FeedEvent, now: Date) {
  const lines = [
    "BEGIN:VEVENT",
    // One id per date, so a changed date replaces the right one in the calendar app.
    `UID:event-${e.id}-${compactDate(e.startDate)}@${DOMAIN}`,
    `DTSTAMP:${stamp(e.updatedAt ?? now)}`,
  ];
  if (e.startTime) {
    const start = kenyaTime(e.startDate, e.startTime);
    // No end time: an hour long (or until the same time on the last day of a longer event).
    const end = e.endTime
      ? kenyaTime(e.endDate, e.endTime)
      : e.endDate !== e.startDate
        ? kenyaTime(e.endDate, e.startTime)
        : new Date(start.getTime() + 3600000);
    lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`);
  } else {
    // All-day events end on the day after their last day.
    lines.push(`DTSTART;VALUE=DATE:${compactDate(e.startDate)}`, `DTEND;VALUE=DATE:${compactDate(addDays(e.endDate, 1))}`);
  }
  lines.push(`SUMMARY:${escapeText(e.title)}`);
  if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
  lines.push(`CATEGORIES:${escapeText(categoryNames[e.category] ?? "Other")}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  return lines;
}

export function calendarFeed(name: string, events: FeedEvent[], now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Petal Girls Senior School//School Portal//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    "X-WR-TIMEZONE:Africa/Nairobi",
    // Ask calendar apps to check for changes every few hours (Google decides for itself).
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    ...events.flatMap((e) => eventLines(e, now)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
