// Names and helpers for the Email Log page and its viewer.
import type { EmailStatus } from "../../api/types";

// What each email was for (the `category` the backend saves).
export const categoryNames: Record<string, string> = {
  announcement: "Announcement",
  attendance: "Absence",
  fees: "Fee receipt",
  "fee-invoice": "Fee invoice",
  "fee-reminder": "Fee reminder",
  "password-reset": "Password reset link",
  "account-welcome": "New account welcome",
  "report-card": "Report card ready",
  "contact-office": "Contact form → office",
  "contact-autoreply": "Contact form auto-reply",
  test: "Test email",
};

export const statusNames: Record<EmailStatus, string> = {
  queued: "Waiting",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  bounced: "Bounced",
  logged: "Not sent",
};

// The status tabs above the list. "Waiting" also counts emails being sent right now.
export const statusTabs: { value: "" | EmailStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "queued", label: "Waiting" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
  { value: "bounced", label: "Bounced" },
  { value: "logged", label: "Not sent" },
];

export type EmailFilters = { status: string; category: string; q: string; from: string; to: string };
export const emptyFilters: EmailFilters = { status: "", category: "", q: "", from: "", to: "" };

// "/email-log?status=failed&q=jane&before=…" with only the filters that are set.
export function emailLogQuery(path: string, filters: EmailFilters, before?: string) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value.trim()) params.set(key, value.trim());
  if (before) params.set("before", before);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

// "22 Dec, 14:05" on one line; the year is added only when it isn't this year.
export function shortWhen(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const day = date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
  const time = date.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" });
  return `${day}, ${time}`;
}

// A mailing's counts as short words: "296 sent", "4 failed", "3 waiting".
export function mailingCountParts(counts: Partial<Record<EmailStatus, number>>) {
  const waiting = (counts.queued ?? 0) + (counts.sending ?? 0);
  const parts: { status: EmailStatus; text: string }[] = [];
  if (counts.sent) parts.push({ status: "sent", text: `${counts.sent} sent` });
  if (waiting) parts.push({ status: "queued", text: `${waiting} waiting` });
  if (counts.failed) parts.push({ status: "failed", text: `${counts.failed} failed` });
  if (counts.bounced) parts.push({ status: "bounced", text: `${counts.bounced} bounced` });
  if (counts.logged) parts.push({ status: "logged", text: `${counts.logged} not sent` });
  return parts;
}
