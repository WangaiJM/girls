// Summary figures for the portal dashboard. Read-only: it only counts and reads existing records.
//
// Admins and staff get school-wide figures (students, staff, classes, today's attendance,
// enrolment per class and the latest marks entered); finance users (admins, bursar, principal)
// also get a fees summary. Students and parents get figures for
// her / their daughters: attendance this year, the latest released term result and recent marks.
import { Router } from "express";
import type { Types } from "mongoose";
import { isFinanceUser, requireAuth } from "../../middleware/auth.js";
import { Attendance, todayInKenya } from "../attendance/attendance.model.js";
import { className, SchoolClass } from "../classes/schoolClass.model.js";
import { totalsByStudent } from "../fees/feeHelpers.js";
import { Invoice } from "../fees/invoice.model.js";
import { Payment } from "../fees/payment.model.js";
import { Assessment } from "../results/assessment.model.js";
import { bandFor, getBands, type Band } from "../results/gradingScale.model.js";
import { Mark } from "../results/mark.model.js";
import { buildReport, termsWithAssessments } from "../results/report.js";
import { Student } from "../students/student.model.js";
import { User, type UserDoc } from "../users/user.model.js";

const router = Router();
router.use(requireAuth);

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Recent marks (the dashboard table) ----------

type MarkRecord = {
  _id: Types.ObjectId;
  score: number;
  updatedAt: Date;
  student?: { _id: Types.ObjectId; firstName: string; lastName: string; grade: number } | null;
  subject?: { name: string } | null;
  assessment?: { name: string; outOf: number; released: boolean } | null;
};

async function recentMarks(filter: Record<string, unknown>, bands: Band[]) {
  const marks = (await Mark.find(filter)
    .sort({ updatedAt: -1 })
    .limit(8)
    .populate("student", "firstName lastName grade")
    .populate("subject", "name")
    .populate("assessment", "name outOf released")
    .lean()) as unknown as MarkRecord[];

  // Skip any mark whose student, subject or assessment has since gone.
  return marks
    .filter((m) => m.student && m.subject && m.assessment)
    .map((m) => {
      const percent = (m.score / m.assessment!.outOf) * 100;
      return {
        id: String(m._id),
        studentId: String(m.student!._id),
        studentName: `${m.student!.firstName} ${m.student!.lastName}`,
        grade: m.student!.grade,
        subject: m.subject!.name,
        assessment: m.assessment!.name,
        score: m.score,
        outOf: m.assessment!.outOf,
        percent: round1(percent),
        level: bandFor(percent, bands).code,
        released: m.assessment!.released,
        date: m.updatedAt,
      };
    });
}

// ---------- Admins and staff ----------

async function schoolSummary() {
  const today = todayInKenya();
  const bands = await getBands();

  // This year's classes; early in a new year before any are set up, show the latest year's.
  let year = Number(today.slice(0, 4));
  if ((await SchoolClass.countDocuments({ year })) === 0) {
    const latest = await SchoolClass.findOne().sort({ year: -1 }).lean();
    if (latest) year = latest.year;
  }
  const classes = await SchoolClass.find({ year }).sort({ grade: 1, stream: 1 }).lean();

  const [students, staff, parents] = await Promise.all([
    Student.countDocuments({ status: "active" }),
    User.countDocuments({ role: "staff", isActive: true }),
    User.countDocuments({ role: "parent", isActive: true }),
  ]);

  // Active students per class, for the enrolment chart.
  const perClass: { _id: Types.ObjectId; count: number }[] = await Student.aggregate([
    { $match: { status: "active", schoolClass: { $in: classes.map((c) => c._id) } } },
    { $group: { _id: "$schoolClass", count: { $sum: 1 } } },
  ]);
  const enrolment = classes.map((c) => ({
    label: `G${c.grade} ${c.stream}`,
    name: className(c),
    count: perClass.find((p) => String(p._id) === String(c._id))?.count ?? 0,
  }));

  // Today's registers: how many students were marked each way.
  const byStatus: { _id: string; count: number }[] = await Attendance.aggregate([
    { $match: { date: today } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const countOf = (status: string) => byStatus.find((s) => s._id === status)?.count ?? 0;

  return {
    kind: "school" as const,
    year,
    today,
    counts: { students, staff, parents, classes: classes.length },
    enrolment,
    attendance: {
      present: countOf("present"),
      late: countOf("late"),
      absent: countOf("absent"),
      excused: countOf("excused"),
    },
    // Staff see unreleased marks too (as on report cards); the table marks them as such.
    recentMarks: await recentMarks({}, bands),
  };
}

// ---------- Fees (finance users only) ----------

// What is owed across the school, and what has come in this term.
// There are no term dates in the system, so "this term" is the latest term that has been billed,
// counted from the day its first invoice was made (the school bills at the start of each term).
async function feesSummary() {
  // Every student, including those who have left: they may still owe.
  const totals = await totalsByStudent();
  let owing = 0;
  let studentsOwing = 0;
  let credit = 0;
  for (const t of totals.values()) {
    const balance = t.invoiced - t.paid;
    if (balance > 0) {
      owing += balance;
      studentsOwing += 1;
    } else credit -= balance;
  }

  const latest = await Invoice.findOne().sort({ year: -1, term: -1, createdAt: 1 }).lean();
  if (!latest) return { owing, studentsOwing, credit, term: null };

  const billed = await Invoice.aggregate<{ sum: number }>([
    { $match: { year: latest.year, term: latest.term } },
    { $group: { _id: null, sum: { $sum: "$total" } } },
  ]);
  const since = latest.createdAt.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  const received = await Payment.aggregate<{ sum: number; count: number }>([
    { $match: { isVoid: false, date: { $gte: since } } },
    { $group: { _id: null, sum: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);

  return {
    owing,
    studentsOwing,
    credit,
    term: {
      year: latest.year,
      term: latest.term,
      since,
      billed: billed[0]?.sum ?? 0,
      received: received[0]?.sum ?? 0,
      payments: received[0]?.count ?? 0,
    },
  };
}

// ---------- Students and parents ----------

type FamilyStudent = {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  grade: number;
  subjects: string[];
  schoolClass?: { grade: number; stream: string } | null;
};

async function familySummary(user: UserDoc) {
  const today = todayInKenya();
  const year = Number(today.slice(0, 4));
  const bands = await getBands();

  const filter = user.role === "student" ? { user: user._id } : { parents: user._id };
  const students = (await Student.find(filter)
    .sort({ firstName: 1 })
    .populate("schoolClass", "grade stream")
    .lean()) as unknown as FamilyStudent[];

  const children = [];
  for (const s of students) {
    // Attendance this school year (one record per school day she was registered).
    const records = await Attendance.find({ student: s._id, date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } })
      .select("status")
      .lean();
    const count = (status: string) => records.filter((r) => r.status === status).length;

    // Her latest term with released marks.
    const terms = await termsWithAssessments(s, true);
    let latest = null;
    if (terms.length > 0) {
      const report = await buildReport(s, terms[0].year, terms[0].term, true);
      if (report.overall.percent !== null) {
        latest = {
          year: report.year,
          term: report.term,
          percent: report.overall.percent,
          level: report.overall.level,
          subjects: report.subjects
            .filter((sub) => sub.percent !== null)
            .map((sub) => ({ name: sub.name, percent: sub.percent as number })),
        };
      }
    }

    children.push({
      id: String(s._id),
      name: `${s.firstName} ${s.lastName}`,
      className: s.schoolClass ? className(s.schoolClass) : `Grade ${s.grade}`,
      attendance: { present: count("present"), late: count("late"), absent: count("absent"), excused: count("excused") },
      latest,
    });
  }

  // Each daughter's latest marks (so one sister's marks don't crowd out the other's).
  // Released marks only: students and parents never see unreleased ones.
  const released = await Assessment.distinct("_id", { released: true });
  const marks = [];
  for (const s of students) {
    marks.push(...(await recentMarks({ student: s._id, assessment: { $in: released } }, bands)));
  }

  return { kind: "family" as const, year, children, recentMarks: marks };
}

// GET /api/dashboard/stats
router.get("/stats", async (req, res) => {
  const user = req.user!;
  const isSchool = user.role === "admin" || user.role === "staff";
  if (!isSchool) {
    res.json(await familySummary(user));
    return;
  }
  const summary = await schoolSummary();
  res.json(isFinanceUser(user) ? { ...summary, fees: await feesSummary() } : summary);
});

export default router;
