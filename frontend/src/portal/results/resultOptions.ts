// Shared bits for the results pages.
import type { AssessmentType, Band, Broadsheet } from "../../api/types";
import type { User } from "../../auth/authContext";

export const typeNames: Record<AssessmentType, string> = { cat: "CAT", exam: "Exam", other: "Other" };

// The band a percentage falls in (same rule as the backend: rounded first, so 89.6% counts as 90%).
// `bands` come from the server highest first.
export function bandFor(percent: number, bands: Band[]) {
  const rounded = Math.round(percent);
  return bands.find((b) => rounded >= b.min) ?? bands[bands.length - 1];
}

// One CSV value: quoted when it holds a comma, quote or line break.
const csvValue = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// The class marks report as CSV, for Excel: a row per student, then the subject means.
// A missing mark is "-"; a subject she doesn't take is left empty.
export function broadsheetCsv(sheet: Broadsheet) {
  const header = ["Position", "Adm. no.", "Name", ...sheet.subjects.map((s) => s.name), "Subjects", "Total", "Mean %", "Level", "Mean points"];
  const rows = sheet.rows.map((r) => [
    r.position,
    r.admissionNo,
    r.name,
    ...r.cells.map((c) => (c === null ? "" : (c.percent ?? "-"))),
    r.subjectsGraded,
    r.total,
    r.mean,
    r.level,
    r.meanPoints,
  ]);
  const means = ["", "", "Subject mean", ...sheet.subjects.map((s) => s.mean), "", "", sheet.summary.mean, sheet.summary.level, ""];
  return [header, ...rows, means].map((row) => row.map(csvValue).join(",")).join("\r\n");
}

// Saves text as a file through a temporary link.
export function downloadFile(name: string, text: string, type: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

// Who may write the principal's remark: admins and staff whose position is Principal.
// Keep in step with isPrincipal() in the backend's middleware/auth.ts.
export function canWritePrincipalRemark(user: User | null) {
  if (!user) return false;
  return user.role === "admin" || (user.role === "staff" && (user.position ?? "").trim().toLowerCase() === "principal");
}

export const REMARK_MAX = 500; // as the backend's reportRemark.model.ts
