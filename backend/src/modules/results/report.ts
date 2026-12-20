// Builds a student's report card for one term.
//
// For each subject she takes: her score in each of the term's assessments, then the term
// result = weighted average of the percentages. An assessment she has no mark for is left
// out of the average (its weight is not counted), so a missed CAT doesn't count as zero.
import type { Types } from "mongoose";
import { Subject, takesSubject } from "../subjects/subject.model.js";
import { Assessment } from "./assessment.model.js";
import { bandFor, getBands } from "./gradingScale.model.js";
import { Mark } from "./mark.model.js";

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
    const scores: Record<string, { score: number; percent: number }> = {};
    const comments: string[] = [];
    let weighted = 0;
    let weightUsed = 0;

    for (const a of assessments) {
      const mark = marks.find((m) => String(m.assessment) === String(a._id) && String(m.subject) === String(subject._id));
      if (!mark) continue;
      const percent = (mark.score / a.outOf) * 100;
      scores[String(a._id)] = { score: mark.score, percent: round1(percent) };
      weighted += percent * a.weight;
      weightUsed += a.weight;
      if (mark.comment) comments.push(mark.comment);
    }

    const percent = weightUsed > 0 ? weighted / weightUsed : null;
    const band = percent === null ? null : bandFor(percent, bands);
    return {
      subjectId: String(subject._id),
      name: subject.name,
      isCore: Boolean(subject.isCore),
      scores,
      percent: percent === null ? null : round1(percent),
      level: band?.code,
      levelLabel: band?.label ?? undefined,
      points: band?.points,
      comments,
    };
  });

  // Overall: average of the subjects that have a term result.
  const graded = subjectRows.filter((s) => s.percent !== null);
  const overallPercent = graded.length > 0 ? graded.reduce((sum, s) => sum + (s.percent ?? 0), 0) / graded.length : null;
  const overallBand = overallPercent === null ? null : bandFor(overallPercent, bands);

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
      percent: overallPercent === null ? null : round1(overallPercent),
      level: overallBand?.code,
      levelLabel: overallBand?.label ?? undefined,
      meanPoints: graded.length > 0 ? round1(graded.reduce((sum, s) => sum + (s.points ?? 0), 0) / graded.length) : null,
      subjectsGraded: graded.length,
    },
    bands,
  };
}
