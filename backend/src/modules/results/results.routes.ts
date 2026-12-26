// Results: grading scale, assessments, mark entry and report cards.
//   - Admins manage the grading scale and assessments, and can enter any marks.
//   - Staff enter marks only for the subjects and classes they are assigned to teach,
//     and only until the assessment is released.
//   - Students and parents see report cards built from released assessments only.
import { Router, type Response } from "express";
import { z } from "zod";
import { isPrincipal, requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import type { UserDoc } from "../users/user.model.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { Subject, takesSubject } from "../subjects/subject.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import { ASSESSMENT_TYPES, Assessment } from "./assessment.model.js";
import { DEFAULT_BANDS, GradingScale, getBands } from "./gradingScale.model.js";
import { Mark } from "./mark.model.js";
import { buildBroadsheet, classMembers } from "./broadsheet.js";
import { reportCard } from "./report.js";
import { photoBytes, reportCardsPdf } from "./reportPdf.js";
import { REMARK_KINDS, REMARK_MAX, ReportRemark, type RemarkKind } from "./reportRemark.model.js";
import { earlierMailings, mailingView, planReportEmails, sendReportEmails } from "./reportEmails.js";
import { ReportMailing } from "./reportMailing.model.js";
import { mailingProgress } from "../email/mailingProgress.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

// ---------- Grading scale ----------

const scaleSchema = z.object({
  bands: z
    .array(
      z.object({
        code: z.string().trim().min(1, "Every band needs a code, e.g. EE1"),
        label: z.string().trim().optional(),
        min: z.number().min(0, "Lowest % must be 0–100").max(100, "Lowest % must be 0–100"),
        points: z.number().min(0, "Points can't be negative"),
      }),
    )
    .min(1, "Add at least one band")
    .max(15)
    .refine((bands) => bands.some((b) => b.min === 0), "One band must start at 0%, so every score gets a level")
    .refine((bands) => new Set(bands.map((b) => b.min)).size === bands.length, "Two bands start at the same %"),
});

router.get("/scale", async (_req, res) => {
  const saved = await GradingScale.exists({});
  res.json({ bands: await getBands(), isDefault: !saved });
});

router.put("/scale", requireRole("admin"), async (req, res) => {
  const { bands } = scaleSchema.parse(req.body);
  await GradingScale.updateOne({}, { bands }, { upsert: true });
  res.json({ bands: await getBands(), isDefault: false, message: "Grading scale saved." });
});

// Back to the built-in CBC scale.
router.delete("/scale", requireRole("admin"), async (_req, res) => {
  await GradingScale.deleteMany({});
  res.json({ bands: DEFAULT_BANDS, isDefault: true, message: "Grading scale reset to the CBC default." });
});

// ---------- Assessments ----------

const assessmentSchema = z.object({
  name: z.string().trim().min(2, "Enter a name, e.g. Term 1 CAT 1"),
  type: z.enum(ASSESSMENT_TYPES),
  year: z.number().int().min(2020, "Enter a valid year").max(2100),
  term: z.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3"),
  grades: z.array(z.number().int().min(10).max(12)).min(1, "Pick at least one grade"),
  outOf: z.number().positive("Out of must be more than 0").max(1000),
  weight: z.number().positive("Weight must be more than 0").max(100, "Weight is at most 100"),
});

type AssessmentRecord = {
  _id: unknown;
  name: string;
  type: string;
  year: number;
  term: number;
  grades: number[];
  outOf: number;
  weight: number;
  released: boolean;
  releasedAt?: Date | null;
};

function assessmentView(a: AssessmentRecord, markCount?: number) {
  return {
    id: String(a._id),
    name: a.name,
    type: a.type,
    year: a.year,
    term: a.term,
    grades: a.grades,
    outOf: a.outOf,
    weight: a.weight,
    released: a.released,
    releasedAt: a.releasedAt ?? undefined,
    markCount,
  };
}

async function findAssessmentOr404(id: unknown) {
  const assessment = await Assessment.findById(id).catch(() => null);
  if (!assessment) throw new ApiError(404, "Assessment not found.");
  return assessment;
}

// GET /api/results/assessments?year=2027 — newest first. Students and parents see released ones only.
router.get("/assessments", async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query.year) filter.year = Number(req.query.year);
  const isStaff = ["admin", "staff"].includes(req.user!.role);
  if (!isStaff) filter.released = true;

  const assessments = (await Assessment.find(filter).sort({ year: -1, term: -1, createdAt: -1 }).lean()) as unknown as AssessmentRecord[];

  // How many marks each has, so admins can see progress.
  const counts = isStaff
    ? await Mark.aggregate<{ _id: unknown; count: number }>([{ $group: { _id: "$assessment", count: { $sum: 1 } } }])
    : [];
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));

  res.json({ assessments: assessments.map((a) => assessmentView(a, isStaff ? (countById.get(String(a._id)) ?? 0) : undefined)) });
});

router.post("/assessments", requireRole("admin"), async (req, res) => {
  const data = assessmentSchema.parse(req.body);
  const assessment = await Assessment.create(data);
  res.status(201).json({ assessment: assessmentView(assessment.toObject() as unknown as AssessmentRecord) });
});

router.patch("/assessments/:id", requireRole("admin"), async (req, res) => {
  const data = assessmentSchema.partial().extend({ released: z.boolean().optional() }).parse(req.body);
  const assessment = await findAssessmentOr404(req.params.id);

  // Saved scores are out of the old total, so it can't change once marks exist.
  if (data.outOf !== undefined && data.outOf !== assessment.outOf && (await Mark.exists({ assessment: assessment._id }))) {
    throw new ApiError(400, `Marks have been entered out of ${assessment.outOf}, so "out of" can't change now.`);
  }

  if (data.released !== undefined && data.released !== assessment.released) {
    assessment.releasedAt = data.released ? new Date() : undefined;
  }
  assessment.set(data);
  await assessment.save();
  res.json({ assessment: assessmentView(assessment.toObject() as unknown as AssessmentRecord) });
});

router.delete("/assessments/:id", requireRole("admin"), async (req, res) => {
  const assessment = await findAssessmentOr404(req.params.id);
  const markCount = await Mark.countDocuments({ assessment: assessment._id });
  if (markCount > 0) {
    throw new ApiError(400, `This assessment has ${markCount} mark${markCount === 1 ? "" : "s"} entered, so it cannot be deleted.`);
  }
  await assessment.deleteOne();
  res.json({ message: "Assessment deleted." });
});

// ---------- Mark entry ----------

// Staff may enter marks only for a subject they teach in that class. Admins may enter any.
async function checkCanEnterMarks(user: UserDoc, classId: unknown, subjectId: unknown) {
  if (user.role === "admin") return;
  const filter: Record<string, unknown> = { schoolClass: classId, subject: subjectId, teacher: user._id };
  const assigned = await TeachingAssignment.exists(filter).catch(() => null);
  if (!assigned) throw new ApiError(403, "You are not assigned to teach this subject in this class.");
}

// Loads the assessment, class and subject, checks they fit together, and lists the active
// students in the class who take the subject.
async function loadMarkSheet(assessmentId: unknown, classId: unknown, subjectId: unknown) {
  const assessment = await findAssessmentOr404(assessmentId);
  const schoolClass = await SchoolClass.findById(classId).catch(() => null);
  const subject = await Subject.findById(subjectId).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");
  if (!subject) throw new ApiError(404, "Subject not found.");
  if (!assessment.grades.includes(schoolClass.grade)) {
    throw new ApiError(400, `${assessment.name} is not for Grade ${schoolClass.grade}.`);
  }

  const classStudents = await Student.find({ schoolClass: schoolClass._id, status: "active" })
    .sort({ lastName: 1, firstName: 1 })
    .lean();
  const students = classStudents.filter((s) => takesSubject(s.subjects ?? [], subject));
  return { assessment, schoolClass, subject, students };
}

const markQuerySchema = z.object({
  assessmentId: z.string().min(1, "Pick an assessment"),
  classId: z.string().min(1, "Pick a class"),
  subjectId: z.string().min(1, "Pick a subject"),
});

// GET /api/results/marks?assessmentId=...&classId=...&subjectId=... — the mark sheet.
router.get("/marks", requireRole("admin", "staff"), async (req, res) => {
  const query = markQuerySchema.parse(req.query);
  await checkCanEnterMarks(req.user!, query.classId, query.subjectId);
  const { assessment, schoolClass, subject, students } = await loadMarkSheet(query.assessmentId, query.classId, query.subjectId);

  const marks = await Mark.find({ assessment: assessment._id, subject: subject._id, student: { $in: students.map((s) => s._id) } }).lean();
  const markByStudent = new Map(marks.map((m) => [String(m.student), m]));

  res.json({
    assessment: assessmentView(assessment.toObject() as unknown as AssessmentRecord),
    className: `${className(schoolClass)} (${schoolClass.year})`,
    subjectName: subject.name,
    // Released marks are locked for teachers; admins can still correct them.
    canEdit: req.user!.role === "admin" || !assessment.released,
    bands: await getBands(),
    students: students.map((s) => {
      const mark = markByStudent.get(String(s._id));
      return {
        id: String(s._id),
        admissionNo: s.admissionNo,
        name: [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" "),
        score: mark?.score,
        comment: mark?.comment ?? undefined,
      };
    }),
  });
});

const saveMarksSchema = markQuerySchema.extend({
  marks: z.array(
    z.object({
      studentId: z.string(),
      score: z.number().min(0, "Scores can't be negative").nullable(), // null clears the mark
      comment: z.string().trim().max(300).optional(),
    }),
  ),
});

// PUT /api/results/marks — save the whole sheet at once.
router.put("/marks", requireRole("admin", "staff"), async (req, res) => {
  const data = saveMarksSchema.parse(req.body);
  await checkCanEnterMarks(req.user!, data.classId, data.subjectId);
  const { assessment, subject, students } = await loadMarkSheet(data.assessmentId, data.classId, data.subjectId);

  if (assessment.released && req.user!.role !== "admin") {
    throw new ApiError(403, "These marks have been released, so only an admin can change them now.");
  }

  // Only students on this sheet, and no score above the total.
  const allowed = new Set(students.map((s) => String(s._id)));
  for (const m of data.marks) {
    if (!allowed.has(m.studentId)) throw new ApiError(400, "One of the students is not in this class or doesn't take this subject.");
    if (m.score !== null && m.score > assessment.outOf) {
      throw new ApiError(400, `Scores must be out of ${assessment.outOf}. One score is ${m.score}.`);
    }
  }

  let saved = 0;
  let cleared = 0;
  for (const m of data.marks) {
    const key = { assessment: assessment._id, student: m.studentId, subject: subject._id };
    if (m.score === null) {
      cleared += (await Mark.deleteOne(key)).deletedCount;
    } else {
      await Mark.updateOne(key, { score: m.score, comment: m.comment || undefined, enteredBy: req.user!._id }, { upsert: true });
      saved++;
    }
  }

  res.json({ message: `Saved ${saved} mark${saved === 1 ? "" : "s"}${cleared ? `, cleared ${cleared}` : ""}.` });
});

// ---------- Class marks report (broadsheet) ----------

const broadsheetQuerySchema = z
  .object({
    classId: z.string().min(1, "Pick a class"),
    assessmentId: z.string().optional(),
    term: z.coerce.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3").optional(),
  })
  .refine((q) => q.assessmentId || q.term, "Pick an assessment or a whole term");

// GET /api/results/broadsheet?classId=...&term=2 (whole term) or &assessmentId=... (one assessment).
router.get("/broadsheet", requireRole("admin", "staff"), async (req, res) => {
  const query = broadsheetQuerySchema.parse(req.query);
  const schoolClass = await SchoolClass.findById(query.classId).lean().catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");

  if (query.assessmentId) {
    const assessment = await findAssessmentOr404(query.assessmentId);
    if (assessment.year !== schoolClass.year || !assessment.grades.includes(schoolClass.grade)) {
      throw new ApiError(400, `${assessment.name} is not for ${className(schoolClass)} (${schoolClass.year}).`);
    }
  }

  res.json(await buildBroadsheet(schoolClass, { assessmentId: query.assessmentId, term: query.assessmentId ? undefined : query.term }));
});

// ---------- Report-card remarks ----------

// The class teacher writes her class's remarks; the principal (or an admin) writes the
// principal's remark for any class. Admins can write both.
function remarkRights(user: UserDoc, schoolClass: { classTeacher?: unknown }) {
  const isClassTeacher = Boolean(schoolClass.classTeacher) && String(schoolClass.classTeacher) === String(user._id);
  return { classTeacher: user.role === "admin" || isClassTeacher, principal: isPrincipal(user) };
}

async function findClassOr404(id: unknown) {
  const schoolClass = await SchoolClass.findById(id).lean().catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");
  return schoolClass;
}

type RemarkRecord = { text: string; by?: { firstName?: string; lastName?: string } | null; at?: Date | null };
const remarkView = (r?: RemarkRecord | null) =>
  r?.text ? { text: r.text, by: r.by ? [r.by.firstName, r.by.lastName].filter(Boolean).join(" ") : undefined, at: r.at ?? undefined } : undefined;

const remarkQuerySchema = z.object({
  classId: z.string().min(1, "Pick a class"),
  term: z.coerce.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3"),
});

// GET /api/results/remarks?classId=...&term=2 — the class's students with their term results
// (mean, level, position from the marks report) and both remarks.
router.get("/remarks", requireRole("admin", "staff"), async (req, res) => {
  const query = remarkQuerySchema.parse(req.query);
  const schoolClass = await findClassOr404(query.classId);
  const can = remarkRights(req.user!, schoolClass);
  if (!can.classTeacher && !can.principal) {
    throw new ApiError(403, "Only this class's class teacher, the principal and admins can write its remarks.");
  }

  const sheet = await buildBroadsheet(schoolClass, { term: query.term });
  const remarks = await ReportRemark.find({ student: { $in: sheet.rows.map((r) => r.id) }, year: schoolClass.year, term: query.term })
    .populate(personFor(req.user, "classTeacher.by principal.by"))
    .lean();
  const byStudent = new Map(remarks.map((r) => [String(r.student), r]));

  res.json({
    className: sheet.className,
    year: schoolClass.year,
    term: query.term,
    canClassTeacher: can.classTeacher,
    canPrincipal: can.principal,
    hasResults: sheet.summary.ranked > 0,
    students: sheet.rows.map((row) => {
      const saved = byStudent.get(row.id);
      return {
        id: row.id,
        admissionNo: row.admissionNo,
        name: row.name,
        mean: row.mean,
        level: row.level,
        position: row.position,
        ranked: sheet.summary.ranked,
        classTeacher: remarkView(saved?.classTeacher as RemarkRecord | undefined),
        principal: remarkView(saved?.principal as RemarkRecord | undefined),
      };
    }),
  });
});

const saveRemarksSchema = remarkQuerySchema.extend({
  kind: z.enum(REMARK_KINDS),
  remarks: z.array(
    z.object({
      studentId: z.string(),
      text: z.string().trim().max(REMARK_MAX, `A remark can be at most ${REMARK_MAX} characters`), // empty clears it
    }),
  ),
});

// PUT /api/results/remarks — save one column (class teacher's or principal's) for the class.
router.put("/remarks", requireRole("admin", "staff"), async (req, res) => {
  const data = saveRemarksSchema.parse(req.body);
  const schoolClass = await findClassOr404(data.classId);
  const kind: RemarkKind = data.kind;
  if (!remarkRights(req.user!, schoolClass)[kind]) {
    throw new ApiError(403, kind === "principal"
      ? "Only the principal and admins can write the principal's remarks."
      : "Only this class's class teacher and admins can write the class teacher's remarks.");
  }

  const members = new Set((await classMembers(schoolClass)).map((s) => String(s._id)));
  if (data.remarks.some((r) => !members.has(r.studentId))) {
    throw new ApiError(400, "One of the students is not in this class.");
  }

  let saved = 0;
  let cleared = 0;
  for (const r of data.remarks) {
    const key = { student: r.studentId, year: schoolClass.year, term: data.term };
    const existing = await ReportRemark.findOne(key);
    const current = existing?.[kind]?.text ?? "";
    if (r.text === current) continue; // unchanged: keep who wrote it and when

    if (r.text) {
      await ReportRemark.updateOne(key, { [kind]: { text: r.text, by: req.user!._id, at: new Date() } }, { upsert: true });
      saved++;
    } else if (existing) {
      existing.set(kind, undefined);
      if (!existing.classTeacher && !existing.principal) await existing.deleteOne();
      else await existing.save();
      cleared++;
    }
  }

  res.locals.auditLabel = `${className(schoolClass)} (${schoolClass.year}) Term ${data.term}`;
  const plural = (n: number) => `${n} remark${n === 1 ? "" : "s"}`;
  const message = [saved && `Saved ${plural(saved)}`, cleared && `${saved ? "cleared" : "Cleared"} ${plural(cleared)}`].filter(Boolean).join(", ");
  res.json({ message: message ? `${message}.` : "No changes to save." });
});

// ---------- Report cards ----------

// Loads the student for a report card and checks the user may see it. Students see their own,
// parents their daughters', staff and admins everyone's (unreleased marks too).
async function reportStudentFor(user: UserDoc, studentId: unknown) {
  const student = await Student.findById(studentId).populate("schoolClass", "grade stream year").lean().catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");

  const isStaff = user.role === "admin" || user.role === "staff";
  const isSelf = user.role === "student" && String(student.user) === String(user._id);
  const isParent = user.role === "parent" && (student.parents ?? []).some((p) => String(p) === String(user._id));
  if (!isStaff && !isSelf && !isParent) throw new ApiError(403, "You do not have permission to see this report.");
  return { student, releasedOnly: !isStaff };
}

// Sends a PDF as a download. The file name keeps to plain characters so every browser accepts it.
function sendPdf(res: Response, pdf: Buffer, fileName: string) {
  const safeName = fileName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // Zoë → Zoe
    .replace(/[^A-Za-z0-9 ()._-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(pdf);
}

// GET /api/results/report/:studentId?year=2027&term=1 — leave out year/term for the latest term.
router.get("/report/:studentId", async (req, res) => {
  const { student, releasedOnly } = await reportStudentFor(req.user!, req.params.studentId);
  res.json(await reportCard(student, { releasedOnly, year: Number(req.query.year), term: Number(req.query.term) }));
});

// GET /api/results/report/:studentId/pdf?year=2027&term=1 — the same report card as a PDF.
router.get("/report/:studentId/pdf", async (req, res) => {
  const { student, releasedOnly } = await reportStudentFor(req.user!, req.params.studentId);
  const card = await reportCard(student, { releasedOnly, year: Number(req.query.year), term: Number(req.query.term) });
  if (!card.report || card.report.assessments.length === 0) throw new ApiError(404, "There are no results to put on a report card yet.");

  const pdf = await reportCardsPdf([{ card, photo: await photoBytes(student.photo) }]);
  sendPdf(res, pdf, `Report card ${card.student.name} ${card.report.year} Term ${card.report.term}.pdf`);
});

const classCardsQuerySchema = z.object({
  classId: z.string().min(1, "Pick a class"),
  term: z.coerce.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3"),
});

// GET /api/results/report-cards/pdf?classId=...&term=1 — one PDF with a page per student,
// for printing a whole class. The students are those on the class marks report.
router.get("/report-cards/pdf", requireRole("admin", "staff"), async (req, res) => {
  const query = classCardsQuerySchema.parse(req.query);
  const schoolClass = await findClassOr404(query.classId);
  const sheet = await buildBroadsheet(schoolClass, { term: query.term });
  if (sheet.assessments.length === 0) {
    throw new ApiError(400, `There are no assessments for ${sheet.className} in Term ${query.term} yet.`);
  }
  if (sheet.rows.length === 0) throw new ApiError(400, `${sheet.className} has no students.`);

  const pages = [];
  for (const row of sheet.rows) {
    const student = await Student.findById(row.id).populate("schoolClass", "grade stream year").lean();
    if (!student) continue;
    const card = await reportCard(student, { releasedOnly: false, year: schoolClass.year, term: query.term });
    pages.push({ card, photo: await photoBytes(student.photo) });
  }

  const pdf = await reportCardsPdf(pages);
  sendPdf(res, pdf, `Report cards ${className(schoolClass)} ${schoolClass.year} Term ${query.term}.pdf`);
});

// ---------- Emailing report cards to parents (admins) ----------

const reportEmailSchema = z.object({
  year: z.coerce.number().int().min(2000, "Pick a year").max(2100, "Pick a year"),
  term: z.coerce.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3"),
  classId: z.string().optional(), // empty = the whole school (every class of that year)
});

async function reportEmailPlan(input: unknown) {
  const choice = reportEmailSchema.parse(input);
  const plan = await planReportEmails({ ...choice, classId: choice.classId || undefined });
  if (choice.classId && plan.classes.length === 0) throw new ApiError(404, "Class not found.");
  return plan;
}

// GET /api/results/report-emails/preview?year=2027&term=1[&classId=...] — who would be emailed,
// who can't be, and earlier mailings for that term. Sends nothing.
router.get("/report-emails/preview", requireRole("admin"), async (req, res) => {
  const plan = await reportEmailPlan(req.query);
  const { recipients: _recipients, classIds: _classIds, ...preview } = plan;
  res.json({ ...preview, earlier: await earlierMailings(plan, req.user!) });
});

// POST /api/results/report-emails { year, term, classId? } — queue the emails.
router.post("/report-emails", requireRole("admin"), async (req, res) => {
  const plan = await reportEmailPlan(req.body);
  if (plan.classes.length > 0 && plan.classes.every((c) => !c.released)) {
    throw new ApiError(400, `No results for Term ${plan.term}, ${plan.year} are released yet, so there is nothing to tell parents.`);
  }
  if (plan.totals.emails === 0) throw new ApiError(400, "None of these students has a parent who can be emailed.");

  const mailing = await sendReportEmails(plan, req.user!._id);
  res.locals.auditLabel = `${plan.label}, Term ${plan.term} ${plan.year}`; // for the audit log
  res.status(201).json({
    mailing: mailingView(mailing.toObject()),
    message: `${plan.totals.emails} email${plan.totals.emails === 1 ? "" : "s"} queued for the parents of ${plan.totals.students} student${plan.totals.students === 1 ? "" : "s"}.`,
  });
});

// GET /api/results/report-emails — the latest 30 mailings, with how far each has got.
router.get("/report-emails", requireRole("admin"), async (req, res) => {
  const mailings = await ReportMailing.find().sort({ createdAt: -1 }).limit(30).populate(personFor(req.user, "sentBy")).lean();
  const progress = await mailingProgress(mailings.map((m) => String(m._id)));
  res.json({ mailings: mailings.map((m) => ({ ...mailingView(m), progress: progress.get(String(m._id)) })) });
});

export default router;
