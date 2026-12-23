// The class marks report (broadsheet): every student × subject for one class, for one
// assessment or a whole term, with each student's total, mean and position, and each
// subject's mean. Staff see unreleased marks too, as on the staff report card.
//
// Subject results use subjectResult() from report.ts, so a term broadsheet shows exactly
// the figures on each student's report card.
import type { Types } from "mongoose";
import { className } from "../classes/schoolClass.model.js";
import { PromotionRun, type PromotionEntry } from "../promotion/promotionRun.model.js";
import { Student } from "../students/student.model.js";
import { Subject, takesSubject } from "../subjects/subject.model.js";
import { Assessment } from "./assessment.model.js";
import { bandFor, getBands } from "./gradingScale.model.js";
import { Mark } from "./mark.model.js";
import { overallResult, subjectResult } from "./report.js";

type ClassRecord = { _id: Types.ObjectId; grade: number; stream: string; year: number };

const round1 = (n: number) => Math.round(n * 10) / 10;

// Positions by mean %, highest first. Equal means share a position (1, 2, 2, 4).
// Students with no results get no position.
function positions(means: (number | null)[]) {
  return means.map((mean) => (mean === null ? null : means.filter((m) => m !== null && m > mean).length + 1));
}

// Who was in the class: students in it today, plus those a year-end promotion moved out of it
// (so a past year's class still has its students).
export async function classMembers(schoolClass: ClassRecord) {
  const runs = await PromotionRun.find({ undoneAt: null, "entries.fromClass": schoolClass._id }).select("entries").lean();
  const promotedIds = runs.flatMap((run) =>
    (run.entries as PromotionEntry[]).filter((e) => String(e.fromClass) === String(schoolClass._id)).map((e) => e.student),
  );
  return Student.find({ $or: [{ schoolClass: schoolClass._id }, { _id: { $in: promotedIds } }] })
    .sort({ lastName: 1, firstName: 1 })
    .lean();
}

// `assessmentId` for one assessment; otherwise every assessment the class's grade sits that term.
export async function buildBroadsheet(schoolClass: ClassRecord, choice: { assessmentId?: string; term?: number }) {
  const bands = await getBands();

  const assessments = choice.assessmentId
    ? await Assessment.find({ _id: choice.assessmentId }).lean()
    : await Assessment.find({ year: schoolClass.year, term: choice.term, grades: schoolClass.grade }).sort({ createdAt: 1 }).lean();

  const members = await classMembers(schoolClass);
  const marks = await Mark.find({
    assessment: { $in: assessments.map((a) => a._id) },
    student: { $in: members.map((s) => s._id) },
  }).lean();

  // Show active students still in the class, those promoted out of it, and anyone with marks
  // here (e.g. a girl who left during the term). Others who left before it aren't listed.
  const markedStudents = new Set(marks.map((m) => String(m.student)));
  const students = members.filter(
    (s) =>
      markedStudents.has(String(s._id)) ||
      (String(s.schoolClass) === String(schoolClass._id) ? s.status === "active" : true),
  );

  // Columns: every subject one of these students takes or has marks in, core subjects first.
  const allSubjects = await Subject.find().sort({ isCore: -1, name: 1 }).lean();
  const markedSubjects = new Set(marks.map((m) => String(m.subject)));
  const subjects = allSubjects.filter(
    (subject) => markedSubjects.has(String(subject._id)) || students.some((s) => takesSubject(s.subjects ?? [], subject)),
  );

  const rows = students.map((student) => {
    const hers = marks.filter((m) => String(m.student) === String(student._id));
    const cells = subjects.map((subject) => {
      const takes = takesSubject(student.subjects ?? [], subject) || hers.some((m) => String(m.subject) === String(subject._id));
      if (!takes) return null; // doesn't take it: an empty cell, not a missing mark
      const result = subjectResult(assessments, hers, subject._id, bands);
      return { percent: result.percent, level: result.band?.code, points: result.band?.points };
    });

    const taken = cells.filter((c) => c !== null);
    const overall = overallResult(taken, bands);
    const total = taken.reduce((sum, c) => sum + (c.percent ?? 0), 0);
    return {
      id: String(student._id),
      admissionNo: student.admissionNo,
      name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
      status: student.status,
      cells,
      subjectsGraded: overall.subjectsGraded,
      total: overall.subjectsGraded > 0 ? round1(total) : null,
      mean: overall.percent,
      level: overall.band?.code,
      meanPoints: overall.meanPoints,
      position: null as number | null,
    };
  });

  const ranks = positions(rows.map((r) => r.mean));
  rows.forEach((row, i) => (row.position = ranks[i]));
  rows.sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.name.localeCompare(b.name));

  // Each subject's mean over the students with a result in it.
  const subjectMeans = subjects.map((subject, i) => {
    const percents = rows.map((r) => r.cells[i]?.percent).filter((p): p is number => p !== null && p !== undefined);
    const takers = rows.filter((r) => r.cells[i] !== null).length;
    const mean = percents.length > 0 ? percents.reduce((a, b) => a + b, 0) / percents.length : null;
    return {
      id: String(subject._id),
      name: subject.name,
      code: subject.code ?? undefined,
      isCore: Boolean(subject.isCore),
      takers,
      graded: percents.length,
      mean: mean === null ? null : round1(mean),
      level: mean === null ? undefined : bandFor(mean, bands).code,
    };
  });

  // Class mean = average of the ranked students' means; plus how many students got each level.
  const means = rows.map((r) => r.mean).filter((m): m is number => m !== null);
  const classMean = means.length > 0 ? means.reduce((a, b) => a + b, 0) / means.length : null;
  const levelCounts = bands.map((b) => ({ code: b.code, count: rows.filter((r) => r.level === b.code).length }));

  return {
    className: `${className(schoolClass)} (${schoolClass.year})`,
    year: schoolClass.year,
    term: choice.term ?? assessments[0]?.term,
    assessments: assessments.map((a) => ({
      id: String(a._id),
      name: a.name,
      type: a.type,
      outOf: a.outOf,
      weight: a.weight,
      released: a.released,
    })),
    subjects: subjectMeans,
    rows,
    summary: {
      students: rows.length,
      ranked: means.length,
      mean: classMean === null ? null : round1(classMean),
      level: classMean === null ? undefined : bandFor(classMean, bands).code,
      levelCounts,
    },
    bands,
  };
}
