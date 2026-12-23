// Builds a student's report card for one term.
//
// For each subject she takes: her score in each of the term's assessments, then the term
// result = weighted average of the percentages. An assessment she has no mark for is left
// out of the average (its weight is not counted), so a missed CAT doesn't count as zero.
import type { Types } from "mongoose";
import { Attendance } from "../attendance/attendance.model.js";
import { className } from "../classes/schoolClass.model.js";
import { Invoice } from "../fees/invoice.model.js";
import { PromotionRun, type PromotionEntry } from "../promotion/promotionRun.model.js";
import { Subject, takesSubject } from "../subjects/subject.model.js";
import { Assessment } from "./assessment.model.js";
import { type Band, bandFor, getBands } from "./gradingScale.model.js";
import { Mark } from "./mark.model.js";
import { ReportRemark } from "./reportRemark.model.js";

type ReportStudent = { _id: Types.ObjectId; grade: number; subjects: string[] };

const round1 = (n: number) => Math.round(n * 10) / 10;

// Her assessments: those set for her current grade, plus any she has marks in
// (so last year's results still show after she moves up a grade).
async function assessmentFilter(student: ReportStudent, releasedOnly: boolean) {
  const markedIds = await Mark.distinct("assessment", { student: student._id });
  const filter: Record<string, unknown> = { $or: [{ grades: student.grade }, { _id: { $in: markedIds } }] };
  if (releasedOnly) filter.released = true;
  return filter;
}

// The terms she has assessments in, newest first, e.g. [{ year: 2027, term: 1 }].
export async function termsWithAssessments(student: ReportStudent, releasedOnly: boolean) {
  const filter = await assessmentFilter(student, releasedOnly);
  const assessments = await Assessment.find(filter).select("year term").lean();
  const seen = new Map<string, { year: number; term: number }>();
  for (const a of assessments) seen.set(`${a.year}-${a.term}`, { year: a.year, term: a.term });
  return [...seen.values()].sort((a, b) => b.year - a.year || b.term - a.term);
}

type AssessmentLike = { _id: unknown; outOf: number; weight: number };
type MarkLike = { assessment: unknown; subject: unknown; score: number; comment?: string | null };

// One subject's result for one student: her marks (already only hers) in the given assessments.
// Shared by the report card and the class marks report, so both always agree.
export function subjectResult(assessments: AssessmentLike[], marks: MarkLike[], subjectId: unknown, bands: Band[]) {
  const scores: Record<string, { score: number; percent: number }> = {};
  const comments: string[] = [];
  let weighted = 0;
  let weightUsed = 0;

  for (const a of assessments) {
    const mark = marks.find((m) => String(m.assessment) === String(a._id) && String(m.subject) === String(subjectId));
    if (!mark) continue;
    const percent = (mark.score / a.outOf) * 100;
    scores[String(a._id)] = { score: mark.score, percent: round1(percent) };
    weighted += percent * a.weight;
    weightUsed += a.weight;
    if (mark.comment) comments.push(mark.comment);
  }

  const percent = weightUsed > 0 ? weighted / weightUsed : null;
  return {
    scores,
    comments,
    percent: percent === null ? null : round1(percent),
    band: percent === null ? null : bandFor(percent, bands),
  };
}

// Overall: average of the subjects that have a result (subject percents are already rounded to 1 dp).
export function overallResult(subjects: { percent: number | null; points?: number }[], bands: Band[]) {
  const graded = subjects.filter((s) => s.percent !== null);
  const percent = graded.length > 0 ? graded.reduce((sum, s) => sum + (s.percent ?? 0), 0) / graded.length : null;
  return {
    percent: percent === null ? null : round1(percent),
    band: percent === null ? null : bandFor(percent, bands),
    meanPoints: graded.length > 0 ? round1(graded.reduce((sum, s) => sum + (s.points ?? 0), 0) / graded.length) : null,
    subjectsGraded: graded.length,
  };
}

export async function buildReport(student: ReportStudent, year: number, term: number, releasedOnly: boolean) {
  const bands = await getBands();

  const filter = { ...(await assessmentFilter(student, releasedOnly)), year, term };
  const assessments = await Assessment.find(filter).sort({ createdAt: 1 }).lean();

  const marks = await Mark.find({ student: student._id, assessment: { $in: assessments.map((a) => a._id) } }).lean();
  const allSubjects = await Subject.find().sort({ isCore: -1, name: 1 }).lean();

  // Her subjects, plus any subject she has marks in (e.g. an elective she has since dropped).
  const markedSubjectIds = new Set(marks.map((m) => String(m.subject)));
  const subjects = allSubjects.filter(
    (s) => takesSubject(student.subjects, s) || markedSubjectIds.has(String(s._id)),
  );

  const subjectRows = subjects.map((subject) => {
    const result = subjectResult(assessments, marks, subject._id, bands);
    return {
      subjectId: String(subject._id),
      name: subject.name,
      isCore: Boolean(subject.isCore),
      scores: result.scores,
      percent: result.percent,
      level: result.band?.code,
      levelLabel: result.band?.label ?? undefined,
      points: result.band?.points,
      comments: result.comments,
    };
  });

  const overall = overallResult(subjectRows, bands);

  return {
    year,
    term,
    assessments: assessments.map((a) => ({
      id: String(a._id),
      name: a.name,
      type: a.type,
      outOf: a.outOf,
      weight: a.weight,
      released: a.released,
    })),
    subjects: subjectRows,
    overall: {
      percent: overall.percent,
      level: overall.band?.code,
      levelLabel: overall.band?.label ?? undefined,
      meanPoints: overall.meanPoints,
      subjectsGraded: overall.subjectsGraded,
    },
    bands,
  };
}

// ---------- The whole report card (web page and PDF) ----------

type CardStudent = {
  _id: Types.ObjectId;
  admissionNo: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  grade: number;
  subjects?: string[] | null;
  pathway?: string | null;
  photo?: Types.ObjectId | null;
  schoolClass?: unknown; // populated with grade, stream and year
};

// Her details, the terms she has results in, and one term's report with its remarks.
// Without year/term it is the latest term. `releasedOnly` for students and parents.
export async function reportCard(student: CardStudent, options: { releasedOnly: boolean; year?: number; term?: number }) {
  const reportStudent = { _id: student._id, grade: student.grade, subjects: student.subjects ?? [] };
  const terms = await termsWithAssessments(reportStudent, options.releasedOnly);
  const year = options.year || terms[0]?.year;
  const term = options.term || terms[0]?.term;

  // The class she was in that term's year, not necessarily her class today.
  const schoolClass = student.schoolClass as ClassLike | null | undefined;
  const reportClass = year ? await classInYear({ _id: student._id, grade: student.grade, schoolClass }, year) : undefined;
  const studentInfo = {
    id: String(student._id),
    admissionNo: student.admissionNo,
    name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
    grade: student.grade,
    className: year ? reportClass : schoolClass ? `${className(schoolClass)} (${schoolClass.year})` : undefined,
    pathway: student.pathway ?? undefined,
    photo: student.photo ? String(student.photo) : undefined,
  };

  if (!year || !term) return { student: studentInfo, terms, report: null };

  const report = await buildReport(reportStudent, year, term, options.releasedOnly);

  // Remarks show with the term's results: students and parents see them only once at least
  // one of that term's assessments is released.
  const saved =
    !options.releasedOnly || report.assessments.length > 0 ? await ReportRemark.findOne({ student: student._id, year, term }).lean() : null;
  const remarks = { classTeacher: saved?.classTeacher?.text || undefined, principal: saved?.principal?.text || undefined };
  return { student: studentInfo, terms, report: { ...report, remarks } };
}

export type ReportCardResult = Awaited<ReturnType<typeof reportCard>>;

// ---------- Her class in a given year (for the report card's header) ----------

type ClassLike = { grade: number; stream: string; year: number };

// The class she was in during `year`, as "Grade 10 Rose (2026)", or "Grade 10 (2026)" when only
// the grade is known. A student record keeps only her current class, so for a past year this
// looks, in turn, at: her current class (if it is that year's), the year-end promotion that
// moved her on from that year (it logs her class before the move), that year's attendance
// registers, and that year's fee bills (grade only). Undefined if none of them knows.
export async function classInYear(
  student: { _id: Types.ObjectId; grade: number; schoolClass?: ClassLike | null },
  year: number,
) {
  const current = student.schoolClass;
  if (current && current.year === year) return `${className(current)} (${year})`;

  // The latest promotion out of that year that wasn't undone, with her in it.
  const run = await PromotionRun.findOne({ fromYear: year, undoneAt: null, "entries.student": student._id })
    .sort({ createdAt: -1 })
    .lean();
  const entry = (run?.entries as PromotionEntry[] | undefined)?.find((e) => String(e.student) === String(student._id));
  if (entry?.fromClassName) return `${entry.fromClassName} (${year})`;

  // Her last register that year (a class she moved into mid-year wins).
  const register = await Attendance.findOne({ student: student._id, date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } })
    .sort({ date: -1 })
    .populate("schoolClass", "grade stream year")
    .lean();
  const registerClass = register?.schoolClass as unknown as ClassLike | null | undefined;
  if (registerClass) return `${className(registerClass)} (${year})`;

  if (entry) return `Grade ${entry.fromGrade} (${year})`;
  const invoice = await Invoice.findOne({ student: student._id, year }).sort({ term: -1 }).lean();
  if (invoice) return `Grade ${invoice.grade} (${year})`;

  // No class at all yet (e.g. a new student): her current grade, if the report is for this year.
  if (!current && year === new Date().getFullYear()) return `Grade ${student.grade} (${year})`;
  return undefined;
}
