// Names shown on the Audit Log page. The backend records the raw request ("PATCH /api/users/:id");
// these turn it into plain words. An action missing from the list is shown as recorded.
import { csvValue } from "../results/resultOptions";

export type AuditEntry = {
  id: string;
  at: string;
  actor?: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  area: string;
  path?: string;
  targetId?: string;
  label?: string;
  details?: unknown;
  ip?: string;
};

export const areaNames: Record<string, string> = {
  auth: "Logins and passwords",
  users: "User accounts",
  students: "Students",
  classes: "Classes",
  subjects: "Subjects",
  results: "Results and marks",
  promotion: "Promotion",
  timetable: "Timetable",
  attendance: "Attendance",
  events: "Calendar",
  announcements: "Announcements",
  contact: "Website messages",
  "email-log": "Email",
  mailbox: "Principal's Email",
  fees: "Fees",
  mpesa: "M-Pesa",
  site: "Website pages",
  media: "Media library",
  gallery: "Gallery",
  profile: "Profiles and photos",
};

// [method, address pattern, words]. ":id" stands for any record id, "*" for one part of the address.
const actionList: [string, string, string][] = [
  ["", "login", "Logged in"],
  ["", "login-failed", "Failed login"],
  ["", "password-link", "Asked for a password link"],
  ["", "password-reset", "Chose a new password from an emailed link"],
  ["", "script", "Server script"],
  ["POST", "/api/auth/change-password", "Changed their password"],
  ["POST", "/api/users", "Created a user account"],
  ["PATCH", "/api/users/:id", "Edited a user account"],
  ["POST", "/api/users/:id/reset-password", "Reset a password"],
  ["DELETE", "/api/users/:id", "Deleted a user account"],
  ["PATCH", "/api/contact/:id", "Marked a website message"],
  ["DELETE", "/api/contact/:id", "Deleted a website message"],
  ["POST", "/api/announcements", "Posted an announcement"],
  ["PATCH", "/api/announcements/:id", "Edited an announcement"],
  ["DELETE", "/api/announcements/:id", "Deleted an announcement"],
  ["POST", "/api/announcements/files", "Uploaded an announcement file"],
  ["POST", "/api/email-log/:id/retry", "Retried an email"],
  ["POST", "/api/email-log/test", "Sent a test email"],
  ["POST", "/api/mailbox/send", "Sent an email from principal@"],
  ["PATCH", "/api/mailbox/messages/:uid", "Marked an email (principal@)"],
  ["POST", "/api/mailbox/messages/:uid/trash", "Moved an email to Trash (principal@)"],
  ["POST", "/api/mailbox/messages/:uid/inbox", "Moved an email to the Inbox (principal@)"],
  ["POST", "/api/classes", "Created a class"],
  ["PATCH", "/api/classes/:id", "Edited a class"],
  ["DELETE", "/api/classes/:id", "Deleted a class"],
  ["POST", "/api/students/import", "Imported students"],
  ["POST", "/api/students", "Added a student"],
  ["PATCH", "/api/students/:id", "Edited a student record"],
  ["DELETE", "/api/students/:id", "Deleted a student record"],
  ["POST", "/api/students/:id/login", "Gave a student a login"],
  ["POST", "/api/students/:id/parents", "Linked a parent"],
  ["DELETE", "/api/students/:id/parents/:id", "Unlinked a parent"],
  ["POST", "/api/subjects", "Added a subject"],
  ["PATCH", "/api/subjects/:id", "Edited a subject"],
  ["DELETE", "/api/subjects/:id", "Deleted a subject"],
  ["PUT", "/api/subjects/assignments", "Changed subject teachers"],
  ["PUT", "/api/results/scale", "Changed the grading scale"],
  ["DELETE", "/api/results/scale", "Reset the grading scale"],
  ["POST", "/api/results/assessments", "Created an assessment"],
  ["PATCH", "/api/results/assessments/:id", "Edited an assessment"],
  ["DELETE", "/api/results/assessments/:id", "Deleted an assessment"],
  ["PUT", "/api/results/marks", "Entered marks"],
  ["PUT", "/api/results/remarks", "Wrote report-card remarks"],
  ["POST", "/api/results/report-emails", "Emailed report cards to parents"],
  ["POST", "/api/promotion/run", "Ran the year-end promotion"],
  ["POST", "/api/promotion/runs/:id/undo", "Undid a promotion"],
  ["PUT", "/api/timetable/periods", "Changed the bell times"],
  ["PUT", "/api/timetable/class/:id/slot", "Changed a timetable lesson"],
  ["PUT", "/api/attendance/register", "Took attendance"],
  ["POST", "/api/events", "Added a calendar event"],
  ["PATCH", "/api/events/:id", "Edited a calendar event"],
  ["DELETE", "/api/events/:id", "Deleted a calendar event"],
  ["DELETE", "/api/events/:id/dates/:date", "Removed one date of a repeating event"],
  ["PUT", "/api/events/:id/dates/:date", "Changed one date of a repeating event"],
  ["POST", "/api/events/feed", "Made a calendar link (iCal)"],
  ["PUT", "/api/maintenance", "Changed maintenance mode"],
  ["DELETE", "/api/events/feed", "Turned off their calendar link"],
  ["PUT", "/api/fees/structures", "Saved a fee structure"],
  ["DELETE", "/api/fees/structures/:id", "Deleted a fee structure"],
  ["POST", "/api/fees/structures/copy", "Copied fee structures"],
  ["POST", "/api/fees/invoices/generate", "Billed students"],
  ["PATCH", "/api/fees/invoices/:id", "Edited an invoice"],
  ["DELETE", "/api/fees/invoices/:id", "Deleted an invoice"],
  ["POST", "/api/users/:id/password-link", "Emailed a password link"],
  ["POST", "/api/fees/reminders", "Sent fee reminders"],
  ["POST", "/api/fees/invoices/:id/email", "Emailed an invoice to parents"],
  ["PATCH", "/api/fees/students/:id/bursary", "Changed a bursary"],
  ["POST", "/api/fees/payments", "Recorded a payment"],
  ["POST", "/api/fees/payments/:id/void", "Voided a payment"],
  ["POST", "/api/mpesa/prompts", "Sent an M-Pesa prompt"],
  ["POST", "/api/mpesa/paybill/:id/assign", "Matched an M-Pesa payment"],
  ["POST", "/api/mpesa/paybill/:id/set-aside", "Set aside an M-Pesa payment"],
  ["PUT", "/api/site/pages/*", "Saved a website page"],
  ["POST", "/api/site/pages/*/undo", "Undid a website page save"],
  ["POST", "/api/media", "Uploaded to the media library"],
  ["DELETE", "/api/media/:id", "Deleted from the media library"],
  ["POST", "/api/gallery/albums", "Created a gallery album"],
  ["PATCH", "/api/gallery/albums/:id", "Edited a gallery album"],
  ["DELETE", "/api/gallery/albums/:id", "Deleted a gallery album"],
  ["POST", "/api/gallery/albums/:id/photos", "Added a gallery photo"],
  ["PUT", "/api/gallery/albums/:id/order", "Reordered gallery photos"],
  ["PATCH", "/api/gallery/photos/:id", "Edited a photo caption"],
  ["DELETE", "/api/gallery/photos/:id", "Deleted a gallery photo"],
  ["POST", "/api/gallery/photos/:id/move", "Moved a gallery photo to another album"],
  ["PATCH", "/api/profile", "Changed their phone number"],
  ["POST", "/api/profile/photo", "Changed their photo"],
  ["DELETE", "/api/profile/photo", "Removed their photo"],
  ["POST", "/api/profile/students/:id/photo", "Changed a student's photo"],
  ["DELETE", "/api/profile/students/:id/photo", "Removed a student's photo"],
];

const actionWords = new Map(actionList.map(([method, path, words]) => [`${method} ${path}`.trim(), words]));

export function actionName(entry: AuditEntry) {
  // Logins and scripts are stored by name; requests as "METHOD /api/...". Page names count as "*",
  // the mailbox's email numbers as ":uid", and a repeating event's date as ":date".
  const action = entry.action
    .replace(/\/$/, "")
    .replace(/^(\w+ \/api\/mailbox\/messages\/)\d+/, "$1:uid")
    .replace(/^(\w+ \/api\/events\/:id\/dates\/)\d{4}-\d{2}-\d{2}$/, "$1:date");
  const known = actionWords.get(action) ?? actionWords.get(action.replace(/^(\w+ \/api\/site\/pages\/)[^/]+/, "$1*"));
  if (known) return known;
  return entry.action;
}

// For a website page save: which page, from the address.
export function pageName(entry: AuditEntry) {
  const match = entry.path?.match(/^\/api\/site\/pages\/([^/]+)/);
  return match ? match[1] : undefined;
}

// The Audit Log as CSV, for Excel: one row per entry, newest first, with the same words as the page.
export function auditCsv(entries: AuditEntry[]) {
  const header = ["When (Kenya time)", "Who", "Role", "What", "Item", "Area", "IP address", "Details"];
  const rows = entries.map((entry) => [
    kenyaTime(entry.at),
    entry.actorName ?? "Unknown",
    entry.actorRole ?? "",
    actionName(entry),
    entry.label ?? pageName(entry) ?? "",
    areaNames[entry.area] ?? entry.area,
    entry.ip ?? "",
    entry.details === undefined ? "" : JSON.stringify(entry.details),
  ]);
  return [header, ...rows].map((row) => row.map(csvValue).join(",")).join("\r\n");
}

// "2026-12-24 14:05" in Kenyan time (sorts correctly in a spreadsheet).
function kenyaTime(iso: string) {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}
