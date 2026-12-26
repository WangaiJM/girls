// Classes (grade + stream + year). Admins manage them; staff can view the list.
import { Router } from "express";
import { z } from "zod";
import { isSuperAdmin, requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { Attendance } from "../attendance/attendance.model.js";
import { Student } from "../students/student.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import { TimetableEntry } from "../timetable/timetableEntry.model.js";
import { User } from "../users/user.model.js";
import { GRADES, SchoolClass, className } from "./schoolClass.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

const classSchema = z.object({
  grade: z.coerce.number().refine((g) => GRADES.includes(g as 10 | 11 | 12), "Grade must be 10, 11 or 12"),
  stream: z.string().trim().min(1, "Enter a stream name"),
  year: z.coerce.number().int().min(2020, "Enter a valid year").max(2100, "Enter a valid year"),
  classTeacherId: z.string().optional(), // "" means no class teacher
});

type ClassRecord = {
  _id: unknown;
  grade: number;
  stream: string;
  year: number;
  classTeacher?: { _id: unknown; firstName: string; lastName: string } | null;
};

function classView(c: ClassRecord, studentCount = 0) {
  return {
    id: String(c._id),
    grade: c.grade,
    stream: c.stream,
    year: c.year,
    name: className(c),
    classTeacherId: c.classTeacher ? String(c.classTeacher._id) : undefined,
    classTeacherName: c.classTeacher ? `${c.classTeacher.firstName} ${c.classTeacher.lastName}` : undefined,
    studentCount,
  };
}

// The class teacher must be an active staff member or admin.
async function checkTeacher(classTeacherId: string | undefined) {
  if (!classTeacherId) return undefined;
  const teacher = await User.findById(classTeacherId).catch(() => null);
  if (!teacher || !["staff", "admin"].includes(teacher.role)) {
    throw new ApiError(400, "The class teacher must be a staff member.");
  }
  return teacher._id;
}

// Same grade + stream + year already exists? (Stream compared ignoring capitals.)
async function checkNotDuplicate(data: { grade: number; stream: string; year: number }, exceptId?: unknown) {
  const existing = await SchoolClass.findOne({ grade: data.grade, stream: data.stream, year: data.year })
    .collation({ locale: "en", strength: 2 });
  if (existing && String(existing._id) !== String(exceptId)) {
    throw new ApiError(409, `${className(data)} already exists for ${data.year}.`);
  }
}

// GET /api/classes?year=2027 — every class (or one year's), with how many active students each has.
router.get("/", requireRole("admin", "staff"), async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query.year) filter.year = Number(req.query.year);

  const classes = (await SchoolClass.find(filter)
    .sort({ year: -1, grade: 1, stream: 1 })
    .populate(personFor(req.user, "classTeacher"))
    .lean()) as unknown as ClassRecord[];

  // Count active students per class in one query.
  const counts = await Student.aggregate<{ _id: unknown; count: number }>([
    { $match: { status: "active", schoolClass: { $ne: null } } },
    { $group: { _id: "$schoolClass", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));

  res.json({ classes: classes.map((c) => classView(c, countById.get(String(c._id)) ?? 0)) });
});

// GET /api/classes/teachers — staff who can be picked as class teacher.
router.get("/teachers", requireRole("admin"), async (req, res) => {
  const filter: Record<string, unknown> = { role: { $in: ["staff", "admin"] }, isActive: true };
  if (!isSuperAdmin(req.user)) filter.isSuperAdmin = { $ne: true }; // hidden from other admins
  const teachers = await User.find(filter)
    .sort({ lastName: 1, firstName: 1 })
    .select("firstName lastName position");
  res.json({
    teachers: teachers.map((t) => ({
      id: t.id as string,
      name: `${t.firstName} ${t.lastName}`,
      position: t.position,
    })),
  });
});

router.post("/", requireRole("admin"), async (req, res) => {
  const data = classSchema.parse(req.body);
  await checkNotDuplicate(data);
  const created = await SchoolClass.create({
    grade: data.grade,
    stream: data.stream,
    year: data.year,
    classTeacher: await checkTeacher(data.classTeacherId),
  });
  await created.populate(personFor(req.user, "classTeacher"));
  res.status(201).json({ class: classView(created.toObject() as unknown as ClassRecord) });
});

router.patch("/:id", requireRole("admin"), async (req, res) => {
  const data = classSchema.parse(req.body);
  const schoolClass = await SchoolClass.findById(req.params.id).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");
  await checkNotDuplicate(data, schoolClass._id);

  // Students' grade must match their class, so the grade can't change while it has students.
  if (data.grade !== schoolClass.grade && (await Student.exists({ schoolClass: schoolClass._id }))) {
    throw new ApiError(400, "This class has students, so its grade cannot be changed.");
  }

  schoolClass.grade = data.grade;
  schoolClass.stream = data.stream;
  schoolClass.year = data.year;
  schoolClass.classTeacher = (await checkTeacher(data.classTeacherId)) ?? undefined;
  await schoolClass.save();
  res.json({ message: `Saved ${className(schoolClass)}.` });
});

router.delete("/:id", requireRole("admin"), async (req, res) => {
  const schoolClass = await SchoolClass.findById(req.params.id).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");

  // Don't leave students pointing at a class that no longer exists.
  if (await Student.exists({ schoolClass: schoolClass._id })) {
    throw new ApiError(400, "Move the students out of this class before deleting it.");
  }
  // Attendance records would lose their class, so a class with attendance stays.
  if (await Attendance.exists({ schoolClass: schoolClass._id })) {
    throw new ApiError(400, "This class has attendance records, so it cannot be deleted.");
  }

  await TeachingAssignment.deleteMany({ schoolClass: schoolClass._id });
  await TimetableEntry.deleteMany({ schoolClass: schoolClass._id });
  await schoolClass.deleteOne();
  res.json({ message: "Class deleted." });
});

export default router;
