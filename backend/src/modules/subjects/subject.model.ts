import { Schema, model } from "mongoose";

// A subject taught at the school. Core subjects are taken by every student; the others
// (electives) are taken by the students whose record lists them by name.
const subjectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true }, // optional short code, e.g. "BIO"
    isCore: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// No two subjects with the same name (capitals ignored).
subjectSchema.index({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export const Subject = model("Subject", subjectSchema);

// Does a student take this subject? Core: yes. Elective: if her record lists it.
export function takesSubject(studentSubjects: string[], subject: { name: string; isCore?: boolean | null }) {
  if (subject.isCore) return true;
  const name = subject.name.toLowerCase();
  return studentSubjects.some((s) => s.toLowerCase() === name);
}

// Matches typed subject names (e.g. from a form or CSV) to the subject list, ignoring capitals.
// Returns the electives with their proper names, and any names not on the list.
// Core subjects are left out: every student takes them anyway.
export async function matchSubjects(names: string[]) {
  return matchSubjectNames(names, await Subject.find().lean());
}

// The same, against a subject list already loaded (the CSV import loads it once for all rows).
export function matchSubjectNames(names: string[], all: { name: string; isCore?: boolean | null }[]) {
  const byName = new Map(all.map((s) => [s.name.toLowerCase(), s]));
  const electives: string[] = [];
  const unknown: string[] = [];
  for (const typed of names.map((n) => n.trim()).filter(Boolean)) {
    const subject = byName.get(typed.toLowerCase());
    if (!subject) unknown.push(typed);
    else if (!subject.isCore && !electives.includes(subject.name)) electives.push(subject.name);
  }
  return { electives, unknown };
}
