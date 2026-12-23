// Shared bits for the results pages.
import type { AssessmentType, Band, Broadsheet } from "../../api/types";
import type { User } from "../../auth/authContext";
import { csvToRecords, parseCsv } from "../../utils/csv";

export const typeNames: Record<AssessmentType, string> = { cat: "CAT", exam: "Exam", other: "Other" };

// The band a percentage falls in (same rule as the backend: rounded first, so 89.6% counts as 90%).
// `bands` come from the server highest first.
export function bandFor(percent: number, bands: Band[]) {
  const rounded = Math.round(percent);
  return bands.find((b) => rounded >= b.min) ?? bands[bands.length - 1];
}

// One CSV value: quoted when it holds a comma, quote or line break.
export const csvValue = (value: string | number | null | undefined) => {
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

// ---------- Mark sheet CSV (Enter Marks) ----------

// One row of the mark sheet while typing (the score is text so the box can be empty).
export type MarkRow = { id: string; admissionNo: string; name: string; score: string; comment: string };

// The open sheet as CSV, to fill in with Excel and upload again.
export function markSheetCsv(rows: MarkRow[], outOf: number) {
  const header = ["Adm. no.", "Name", `Score / ${outOf}`, "Comment"];
  const lines = rows.map((r) => [r.admissionNo, r.name, r.score, r.comment]);
  return [header, ...lines].map((row) => row.map(csvValue).join(",")).join("\r\n");
}

// Admission numbers are matched ignoring capitals and spaces ("pgs 001" = "PGS001").
const admissionKey = (text: string) => text.toLowerCase().replace(/\s+/g, "");

export type MarksUpload = { rows: MarkRow[]; filled: number; changed: number; blank: number; missing: number; problems: string[] };

// Puts the scores (and comments) from an uploaded CSV into the sheet's rows. Nothing is saved:
// the teacher checks the boxes and presses Save. Columns are found by their headings: one
// starting "Adm" (admission number), one starting "Score" or "Mark", and optionally "Comment".
// A blank score leaves the box as it was, so a half-filled file can't wipe marks; students
// missing from the file are left alone too. Throws when the file has no usable columns.
export function readMarksCsv(text: string, rows: MarkRow[], outOf: number): MarksUpload {
  const records = csvToRecords(parseCsv(text));
  const keys = Object.keys(records[0] ?? {});
  const admCol = keys.find((k) => k.startsWith("adm"));
  const scoreCol = keys.find((k) => k.startsWith("score") || k.startsWith("mark"));
  const commentCol = keys.find((k) => k.startsWith("comment"));
  if (!admCol || !scoreCol) {
    throw new Error('The file needs an "Adm. no." column and a "Score" column. Download the sheet to see the layout.');
  }

  const next = rows.map((r) => ({ ...r }));
  const indexByAdm = new Map(next.map((r, i) => [admissionKey(r.admissionNo), i]));
  const seen = new Set<number>();
  const problems: string[] = [];
  let filled = 0;
  let changed = 0;
  let blank = 0;

  records.forEach((record) => {
    const adm = (record[admCol] ?? "").trim();
    if (!adm) return;
    const index = indexByAdm.get(admissionKey(adm));
    if (index === undefined) {
      problems.push(`${adm} is not on this sheet (not in this class, or doesn't take this subject).`);
      return;
    }
    if (seen.has(index)) {
      problems.push(`${adm} appears more than once; only her first line was used.`);
      return;
    }
    seen.add(index);
    const row = next[index];

    const comment = commentCol ? (record[commentCol] ?? "").trim() : "";
    if (comment) row.comment = comment.slice(0, 300);

    const cell = (record[scoreCol] ?? "").trim();
    if (cell === "" || cell === "-") {
      blank++;
      return;
    }
    const score = Number(cell);
    if (Number.isNaN(score) || score < 0 || score > outOf) {
      problems.push(`${adm} has "${cell}", which is not a score between 0 and ${outOf}. Her box was left as it was.`);
      return;
    }
    if (row.score === "" || Number(row.score) !== score) changed++;
    row.score = String(score);
    filled++;
  });

  return { rows: next, filled, changed, blank, missing: next.length - seen.size, problems };
}
