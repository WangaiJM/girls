// Subjects, and which teacher teaches each subject in each class.
// Admins manage both; staff can view them (and see their own teaching list).
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Mark } from "../results/mark.model.js";
import { Student } from "../students/student.model.js";
import { TimetableEntry } from "../timetable/timetableEntry.model.js";
import { User } from "../users/user.model.js";
import { Subject } from "./subject.model.js";
import { TeachingAssignment } from "./teachingAssignment.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth, requireRole("admin", "staff"));

const subjectSchema = z.object({
  name: z.string().trim().min(2, "Enter the subject name"),
  code: z.string().trim().optional(),
  isCore: z.boolean().optional(),
});

const assignmentSchema = z.object({
  classId: z.string().min(1, "Pick a class"),
  subjectId: z.string().min(1, "Pick a subject"),
  teacherId: z.string().optional(), // "" removes the teacher
});

function subjectView(s: { _id: unknown; name: string; code?: string | null; isCore?: boolean | null }) {
  return { id: String(s._id), name: s.name, code: s.code ?? undefined, isCore: Boolean(s.isCore) };
}

// Same name already used by another subject? (Capitals ignored.)
async function checkNameFree(name: string, exceptId?: unknown) {
  const existing = await Subject.findOne({ name }).collation({ locale: "en", strength: 2 });
  if (existing && String(existing._id) !== String(exceptId)) {
    throw new ApiError(409, `There is already a subject called ${existing.name}.`);
  }
}

// GET /api/subjects — core subjects first, then A–Z.
router.get("/", async (_req, res) => {
  const subjects = await Subject.find().sort({ isCore: -1, name: 1 }).lean();
  res.json({ subjects: subjects.map(subjectView) });
});

router.post("/", requireRole("admin"), async (req, res) => {
  const data = subjectSchema.parse(req.body);
  await checkNameFree(data.name);
  const subject = await Subject.create({ name: data.name, code: data.code || undefined, isCore: data.isCore ?? false });
  res.status(201).json({ subject: subjectView(subject) });
});

router.patch("/:id", requireRole("admin"), async (req, res) => {
  const data = subjectSchema.parse(req.body);
  const subject = await Subject.findById(req.params.id).catch(() => null);
  if (!subject) throw new ApiError(404, "Subject not found.");
  await checkNameFree(data.name, subject._id);

  // Students' records list electives by name, so a rename must update them too.
  const oldName = subject.name;
  subject.name = data.name;
  subject.code = data.code || undefined;
  subject.isCore = data.isCore ?? false;
  await subject.save();
  if (oldName !== subject.name) {
    await Student.updateMany({ subjects: oldName }, { $set: { "subjects.$": subject.name } });
  }

  res.json({ subject: subjectView(subject) });
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  const subject = await Subject.findById(req.params.id).catch(() => null);
  if (!subject) throw new ApiError(404, "Subject not found.");

  // Marks would lose their subject, so a subject with marks stays.
  if (await Mark.exists({ subject: subject._id })) {
    throw new ApiError(400, "This subject has marks entered, so it cannot be deleted.");
  }

  await TeachingAssignment.deleteMany({ subject: subject._id });
  await TimetableEntry.deleteMany({ subject: subject._id });
  await Student.updateMany({}, { $pull: { subjects: subject.name } });
  await subject.deleteOne();
  res.json({ message: "Subject deleted." });
});

type AssignmentRecord = {
  _id: unknown;
  schoolClass: { _id: unknown; grade: number; stream: string; year: number } | null;
  subject: { _id: unknown; name: string } | null;
  teacher: { _id: unknown; firstName: string; lastName: string } | null;
};

function assignmentView(a: AssignmentRecord) {
  return {
    id: String(a._id),
    classId: String(a.schoolClass?._id),
    className: a.schoolClass ? `${className(a.schoolClass)} (${a.schoolClass.year})` : "",
    grade: a.schoolClass?.grade,
    year: a.schoolClass?.year,
    subjectId: String(a.subject?._id),
    subjectName: a.subject?.name ?? "",
    teacherId: String(a.teacher?._id),
    teacherName: a.teacher ? `${a.teacher.firstName} ${a.teacher.lastName}` : "",
  };
}

// GET /api/subjects/assignments?classId=...   or   ?mine=true for the logged-in teacher's classes
router.get("/assignments", async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (typeof req.query.classId === "string" && req.query.classId) filter.schoolClass = req.query.classId;
  if (req.query.mine === "true") filter.teacher = req.user!._id;

  const assignments = (await TeachingAssignment.find(filter)
    .populate("schoolClass", "grade stream year")
    .populate("subject", "name")
    .populate(personFor(req.user, "teacher"))
    .lean()
    .catch(() => [])) as unknown as AssignmentRecord[];

  // Skip any whose class or subject has since been deleted; newest year first.
  const views = assignments
    .filter((a) => a.schoolClass && a.subject && a.teacher)
    .map(assignmentView)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.className.localeCompare(b.className) || a.subjectName.localeCompare(b.subjectName));
  res.json({ assignments: views });
});

// PUT /api/subjects/assignments — set (or with teacherId "" remove) the teacher of a subject in a class.
router.put("/assignments", requireRole("admin"), async (req, res) => {
  const data = assignmentSchema.parse(req.body);
  const schoolClass = await SchoolClass.findById(data.classId).catch(() => null);
  const subject = await Subject.findById(data.subjectId).catch(() => null);
  if (!schoolClass || !subject) throw new ApiError(400, "That class or subject no longer exists.");

  if (!data.teacherId) {
    await TeachingAssignment.deleteOne({ schoolClass: schoolClass._id, subject: subject._id });
    res.json({ message: `No teacher set for ${subject.name}.` });
    return;
  }

  const teacher = await User.findById(data.teacherId).catch(() => null);
  if (!teacher || !["staff", "admin"].includes(teacher.role)) throw new ApiError(400, "Pick a staff member.");

  await TeachingAssignment.updateOne(
    { schoolClass: schoolClass._id, subject: subject._id },
    { teacher: teacher._id },
    { upsert: true },
  );
  res.json({ message: `${teacher.firstName} ${teacher.lastName} teaches ${subject.name} in ${className(schoolClass)}.` });
});

export default router;
