// Student records. Admins manage them; staff can view them;
// students see their own record and parents see their daughters'.
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { Attendance } from "../attendance/attendance.model.js";
import { ApiError } from "../../utils/ApiError.js";
import { GRADES, SchoolClass } from "../classes/schoolClass.model.js";
import { Mark } from "../results/mark.model.js";
import { ReportRemark } from "../results/reportRemark.model.js";
import { matchSubjects } from "../subjects/subject.model.js";
import { User } from "../users/user.model.js";
import { importStudents } from "./studentImport.js";
import { Invoice } from "../fees/invoice.model.js";
import { Payment } from "../fees/payment.model.js";
import { deletePhotoIfUnused } from "../profile/profilePhoto.model.js";
import {
  PATHWAYS,
  RESIDENCES,
  STUDENT_STATUSES,
  Student,
  studentPopulate,
  studentView,
  type PopulatedStudent,
} from "./student.model.js";

const router = Router();
router.use(requireAuth);

const studentSchema = z.object({
  admissionNo: z.string().trim().min(1, "Enter the admission number"),
  firstName: z.string().trim().min(1, "Enter the first name"),
  middleName: z.string().trim().optional(),
  lastName: z.string().trim().min(1, "Enter the last name"),
  dateOfBirth: z.iso.date("Enter a valid date of birth").optional().or(z.literal("")),
  grade: z.coerce.number().refine((g) => GRADES.includes(g as 10 | 11 | 12), "Grade must be 10, 11 or 12"),
  classId: z.string().optional(), // "" means no class yet
  pathway: z.enum(PATHWAYS).optional().or(z.literal("")),
  subjects: z.array(z.string().trim()).optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
  admissionYear: z.number().int().min(2000, "Enter a valid admission year").max(2100).nullable().optional(),
  residence: z.enum(RESIDENCES).optional(),
});

const passwordSchema = z.object({
  password: z.string().min(8, "Temporary password must be at least 8 characters"),
});

const importSchema = z.object({
  csv: z.string().min(1, "Choose a CSV file"),
  year: z.number().int().min(2020).max(2100),
  createLogins: z.boolean(),
  tempPassword: z.string().optional(),
  dryRun: z.boolean(),
});

// Load one student with class, login and parents filled in, ready to send.
async function loadStudentView(id: unknown) {
  const student = (await Student.findById(id).populate(studentPopulate).lean().catch(() => null)) as unknown as
    | PopulatedStudent
    | null;
  if (!student) throw new ApiError(404, "Student not found.");
  return studentView(student);
}

async function findStudentOr404(id: unknown) {
  const student = await Student.findById(id).catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");
  return student;
}

// The class must exist and be for the same grade as the student.
async function checkClass(classId: string | undefined, grade: number) {
  if (!classId) return undefined;
  const schoolClass = await SchoolClass.findById(classId).catch(() => null);
  if (!schoolClass) throw new ApiError(400, "That class no longer exists.");
  if (schoolClass.grade !== grade) {
    throw new ApiError(400, `That class is for Grade ${schoolClass.grade}, but the student is in Grade ${grade}.`);
  }
  return schoolClass._id;
}

// Turn the validated form into the fields saved on the record.
async function studentFields(data: z.infer<typeof studentSchema>) {
  // Subjects must be on the Subjects list; saved with their proper names, core ones left out.
  const { electives, unknown } = await matchSubjects(data.subjects ?? []);
  if (unknown.length > 0) {
    throw new ApiError(400, `Not on the Subjects list: ${unknown.join(", ")}. Add them on the Subjects page first.`);
  }
  return {
    admissionNo: data.admissionNo.toUpperCase(),
    firstName: data.firstName,
    middleName: data.middleName || undefined,
    lastName: data.lastName,
    dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
    grade: data.grade,
    schoolClass: await checkClass(data.classId, data.grade),
    pathway: data.pathway || undefined,
    subjects: electives,
    status: data.status ?? "active",
    admissionYear: data.admissionYear ?? undefined,
    residence: data.residence ?? "day",
  };
}

// The admission number must not belong to another student record.
async function checkAdmissionNoFree(admissionNo: string, exceptId?: unknown) {
  const existing = await Student.findOne({ admissionNo: admissionNo.toUpperCase() });
  if (existing && String(existing._id) !== String(exceptId)) {
    throw new ApiError(409, `Admission number ${admissionNo.toUpperCase()} is already used by another student.`);
  }
}

// A student login account with this admission number that no record is linked to yet.
async function findUnlinkedStudentLogin(admissionNo: string) {
  const user = await User.findOne({ admissionNo: admissionNo.toUpperCase(), role: "student" });
  if (!user || (await Student.exists({ user: user._id }))) return null;
  return user;
}

// GET /api/students/mine — a student's own record, or a parent's daughters.
router.get("/mine", requireRole("student", "parent"), async (req, res) => {
  const filter = req.user!.role === "student" ? { user: req.user!._id } : { parents: req.user!._id };
  const students = (await Student.find(filter).populate(studentPopulate).lean()) as unknown as PopulatedStudent[];
  res.json({ students: students.map(studentView) });
});

// POST /api/students/import — bulk add from a CSV file. Send dryRun: true first to preview.
router.post("/import", requireRole("admin"), async (req, res) => {
  const data = importSchema.parse(req.body);
  const result = await importStudents(data.csv, {
    year: data.year,
    createLogins: data.createLogins,
    tempPassword: data.tempPassword ?? "",
    dryRun: data.dryRun,
  });
  res.json(result);
});

// GET /api/students?grade=10&classId=...&status=active&search=jane
router.get("/", requireRole("admin", "staff"), async (req, res) => {
  const filter: Record<string, unknown> = {};
  const { grade, classId, status, search } = req.query;

  if (typeof grade === "string" && grade) filter.grade = Number(grade);
  if (typeof classId === "string" && classId) filter.schoolClass = classId === "none" ? null : classId;
  if (typeof status === "string" && status) filter.status = status;

  // Every word typed must match a name or the admission number, so "jane wanjiru" works.
  if (typeof search === "string" && search.trim()) {
    filter.$and = search
      .trim()
      .split(/\s+/)
      .map((word) => {
        const pattern = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        return {
          $or: [{ firstName: pattern }, { middleName: pattern }, { lastName: pattern }, { admissionNo: pattern }],
        };
      });
  }

  const students = (await Student.find(filter)
    .sort({ grade: 1, lastName: 1, firstName: 1 })
    .populate(studentPopulate)
    .lean()
    .catch(() => [])) as unknown as PopulatedStudent[];
  res.json({ students: students.map(studentView) });
});

router.get("/:id", requireRole("admin", "staff"), async (req, res) => {
  res.json({ student: await loadStudentView(req.params.id) });
});

router.post("/", requireRole("admin"), async (req, res) => {
  const data = studentSchema.parse(req.body);
  await checkAdmissionNoFree(data.admissionNo);

  // If a student login with this admission number already exists, link it straight away.
  const login = await findUnlinkedStudentLogin(data.admissionNo);

  const student = await Student.create({ ...(await studentFields(data)), user: login?._id });
  res.status(201).json({ student: await loadStudentView(student._id) });
});

router.patch("/:id", requireRole("admin"), async (req, res) => {
  const data = studentSchema.parse(req.body);
  const student = await findStudentOr404(req.params.id);
  res.locals.auditLabel = `${student.firstName} ${student.lastName} (${student.admissionNo})`; // for the audit log
  await checkAdmissionNoFree(data.admissionNo, student._id);

  const wasActive = student.status === "active";
  student.set(await studentFields(data));
  await student.save();
  const isActive = student.status === "active";

  // Keep her login account's name and admission number the same as the record.
  // A student who leaves (left, transferred, graduated) loses portal access with her
  // record; setting her back to Active lets her in again. Parents' logins are kept:
  // they may have other daughters or a fee balance to settle.
  let message: string | undefined;
  if (student.user) {
    const loginChange: Record<string, unknown> = {
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNo: student.admissionNo,
    };
    if (wasActive !== isActive) {
      loginChange.isActive = isActive;
      message = isActive ? "Changes saved. Her login is switched on again." : "Changes saved. Her login is switched off.";
    }
    await User.updateOne({ _id: student.user }, loginChange);
  }

  res.json({ student: await loadStudentView(student._id), message });
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  const student = await findStudentOr404(req.params.id);
  res.locals.auditLabel = `${student.firstName} ${student.lastName} (${student.admissionNo})`; // for the audit log
  // Fee records are money owed and received, so they are never deleted with the student.
  if ((await Invoice.exists({ student: student._id })) || (await Payment.exists({ student: student._id }))) {
    throw new ApiError(400, "She has fee records, so her record can't be deleted. Set her status to Left instead.");
  }
  await Mark.deleteMany({ student: student._id });
  await Attendance.deleteMany({ student: student._id });
  await ReportRemark.deleteMany({ student: student._id });
  await student.deleteOne();
  await deletePhotoIfUnused(student.photo); // her login keeps it, if she has one
  res.json({
    message: student.user
      ? "Student record deleted. Her login account still exists; delete it on the Users page if it is no longer needed."
      : "Student record deleted.",
  });
});

// POST /api/students/:id/login — give the student a login account (admission number + temporary password).
router.post("/:id/login", requireRole("admin"), async (req, res) => {
  const { password } = passwordSchema.parse(req.body);
  const student = await findStudentOr404(req.params.id);
  if (student.user) throw new ApiError(400, "This student already has a login account.");

  // An unlinked student account with the same admission number is linked instead of duplicated.
  const existing = await findUnlinkedStudentLogin(student.admissionNo);
  if (existing) {
    student.user = existing._id;
    // A student who has left doesn't get portal access back by being linked.
    if (student.status !== "active") await User.updateOne({ _id: existing._id }, { isActive: false });
    // The record and her login share one photo: keep whichever exists (the record's first).
    if (student.photo) await User.updateOne({ _id: existing._id }, { $set: { photo: student.photo } });
    else if (existing.photo) student.photo = existing.photo;
    await student.save();
    res.json({
      student: await loadStudentView(student._id),
      message: "An existing login account with this admission number was linked. Its password was not changed.",
    });
    return;
  }

  if (await User.exists({ admissionNo: student.admissionNo })) {
    throw new ApiError(409, "Another account already uses this admission number. Check the Users page.");
  }

  const user = await User.create({
    firstName: student.firstName,
    lastName: student.lastName,
    admissionNo: student.admissionNo,
    role: "student",
    passwordHash: await bcrypt.hash(password, 10),
    mustChangePassword: true,
    isActive: student.status === "active", // off straight away for a student who has left
    photo: student.photo ?? undefined, // the same photo as her record
  });
  student.user = user._id;
  await student.save();

  res.json({
    student: await loadStudentView(student._id),
    message: `Login created. She logs in with ${student.admissionNo} and the temporary password.`,
  });
});

// POST /api/students/:id/parents { parentId } — link a parent account.
router.post("/:id/parents", requireRole("admin"), async (req, res) => {
  const { parentId } = z.object({ parentId: z.string().min(1) }).parse(req.body);
  const student = await findStudentOr404(req.params.id);

  const parent = await User.findById(parentId).catch(() => null);
  if (!parent || parent.role !== "parent") throw new ApiError(400, "Pick a parent account.");

  await Student.updateOne({ _id: student._id }, { $addToSet: { parents: parent._id } });
  res.json({ student: await loadStudentView(student._id) });
});

// DELETE /api/students/:id/parents/:parentId — unlink a parent (the parent account itself stays).
router.delete("/:id/parents/:parentId", requireRole("admin"), async (req, res) => {
  const student = await findStudentOr404(req.params.id);
  await Student.updateOne({ _id: student._id }, { $pull: { parents: req.params.parentId } }).catch(() => null);
  res.json({ student: await loadStudentView(student._id) });
});

export default router;
