// Daily class registers and attendance reports.
// The class teacher, the class's subject teachers and admins take a class's register.
// Parents are emailed (once a day) when their daughter is marked absent.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { sendEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { ATTENDANCE_STATUSES, Attendance, formatSchoolDate, todayInKenya } from "./attendance.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

const dateField = z.iso.date("Enter a valid date");

const registerQuerySchema = z.object({
  classId: z.string().min(1, "Pick a class"),
  date: dateField,
});

const saveRegisterSchema = registerQuerySchema.extend({
  records: z.array(
    z.object({
      studentId: z.string(),
      status: z.enum(ATTENDANCE_STATUSES),
      note: z.string().trim().max(200).optional(),
    }),
  ),
});

const rangeSchema = z.object({
  from: dateField.optional(),
  to: dateField.optional(),
});

type Counts = { present: number; absent: number; late: number; excused: number };

function emptyCounts(): Counts {
  return { present: 0, absent: 0, late: 0, excused: 0 };
}

// Share of marked days she was in school (late still counts as in school), e.g. 96.
function attendanceRate(c: Counts) {
  const marked = c.present + c.absent + c.late + c.excused;
  return marked === 0 ? null : Math.round(((c.present + c.late) / marked) * 100);
}

// Default report range: 1 January of this year up to today.
function dateRange(query: unknown) {
  const range = rangeSchema.parse(query);
  const today = todayInKenya();
  const from = range.from ?? `${today.slice(0, 4)}-01-01`;
  const to = range.to ?? today;
  if (from > to) throw new ApiError(400, "The start date must be before the end date.");
  return { from, to };
}

function fullName(s: { firstName: string; middleName?: string | null; lastName: string }) {
  return [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ");
}

// Admins may mark any class. Staff: their own class (class teacher) or a class they teach a subject in.
async function canMark(user: UserDoc, schoolClass: { _id: unknown; classTeacher?: unknown }) {
  if (user.role === "admin") return true;
  if (user.role !== "staff") return false;
  if (schoolClass.classTeacher && String(schoolClass.classTeacher) === String(user._id)) return true;
  const filter: Record<string, unknown> = { schoolClass: schoolClass._id, teacher: user._id };
  return Boolean(await TeachingAssignment.exists(filter));
}

async function loadClassForMarking(user: UserDoc, classId: unknown) {
  const schoolClass = await SchoolClass.findById(classId).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");
  if (!(await canMark(user, schoolClass))) {
    throw new ApiError(403, "Only the class teacher, the class's subject teachers and admins can take this register.");
  }
  return schoolClass;
}

// Email each parent (with an email address) that their daughter was marked absent.
// Returns true if at least one parent could be emailed.
async function emailAbsence(
  student: { firstName: string; lastName: string; admissionNo: string; parents?: unknown[] },
  classLabel: string,
  date: string,
) {
  const parents = await User.find({ _id: { $in: student.parents ?? [] }, isActive: true, email: { $exists: true, $ne: "" } });
  const name = `${student.firstName} ${student.lastName}`;
  for (const parent of parents) {
    await sendEmail({
      to: parent.email!,
      subject: `Absence: ${name} on ${formatSchoolDate(date)}`,
      category: "attendance",
      content: {
        greeting: `Dear ${parent.firstName},`,
        paragraphs: [
          `${name} (${student.admissionNo}, ${classLabel}) was marked absent from school on ${formatSchoolDate(date)}.`,
          "If you have already told the school about this, please ignore this message. " +
            "Otherwise, please contact the school office as soon as possible.",
        ],
        button: { label: "See her attendance", path: "/portal/my-attendance" },
      },
    });
  }
  return parents.length > 0;
}

// GET /api/attendance/classes — the classes the logged-in staff member can take registers for.
router.get("/classes", requireRole("admin", "staff"), async (req, res) => {
  const user = req.user!;
  let filter: Record<string, unknown> = {};
  if (user.role === "staff") {
    const taught = await TeachingAssignment.find({ teacher: user._id }).distinct("schoolClass");
    filter = { $or: [{ classTeacher: user._id }, { _id: { $in: taught } }] };
  }
  const classes = await SchoolClass.find(filter).sort({ year: -1, grade: 1, stream: 1 }).lean();
  res.json({
    classes: classes.map((c) => ({ id: String(c._id), name: `${className(c)} (${c.year})`, year: c.year })),
    today: todayInKenya(),
  });
});

// GET /api/attendance/register?classId=...&date=2026-12-21 — the class list with any statuses already saved.
router.get("/register", requireRole("admin", "staff"), async (req, res) => {
  const query = registerQuerySchema.parse(req.query);
  const schoolClass = await loadClassForMarking(req.user!, query.classId);

  const students = await Student.find({ schoolClass: schoolClass._id, status: "active" }).sort({ lastName: 1, firstName: 1 }).lean();
  const records = await Attendance.find({ student: { $in: students.map((s) => s._id) }, date: query.date })
    .populate(personFor(req.user, "markedBy"))
    .lean();
  const recordByStudent = new Map(records.map((r) => [String(r.student), r]));

  // Who last saved the register, for the "Taken by" line.
  const latest = [...records].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  const markedBy = latest?.markedBy as unknown as { firstName: string; lastName: string } | null | undefined;

  res.json({
    className: `${className(schoolClass)} (${schoolClass.year})`,
    date: query.date,
    taken: records.length > 0,
    takenBy: markedBy ? `${markedBy.firstName} ${markedBy.lastName}` : undefined,
    takenAt: latest?.updatedAt,
    students: students.map((s) => {
      const record = recordByStudent.get(String(s._id));
      return {
        id: String(s._id),
        admissionNo: s.admissionNo,
        name: fullName(s),
        status: record?.status,
        note: record?.note ?? undefined,
        parentNotified: Boolean(record?.parentNotifiedAt),
      };
    }),
  });
});

// PUT /api/attendance/register — save the whole register, then email parents of new absentees.
router.put("/register", requireRole("admin", "staff"), async (req, res) => {
  const data = saveRegisterSchema.parse(req.body);
  const schoolClass = await loadClassForMarking(req.user!, data.classId);
  if (data.date > todayInKenya()) throw new ApiError(400, "You can't take a register for a future date.");

  const students = await Student.find({ schoolClass: schoolClass._id, status: "active" }).lean();
  const studentById = new Map(students.map((s) => [String(s._id), s]));
  for (const r of data.records) {
    if (!studentById.has(r.studentId)) throw new ApiError(400, "One of the students is not in this class.");
  }

  for (const r of data.records) {
    await Attendance.updateOne(
      { student: r.studentId, date: data.date },
      { schoolClass: schoolClass._id, status: r.status, note: r.note || undefined, markedBy: req.user!._id },
      { upsert: true },
    );
  }

  // Absent students whose parents haven't been told about this day yet.
  const toNotify = await Attendance.find({
    schoolClass: schoolClass._id,
    date: data.date,
    status: "absent",
    parentNotifiedAt: null,
  }).lean();
  const classLabel = className(schoolClass);
  let emailed = 0;
  const noEmail: string[] = [];
  for (const record of toNotify) {
    const student = studentById.get(String(record.student));
    if (!student) continue;
    if (await emailAbsence(student, classLabel, data.date)) {
      await Attendance.updateOne({ _id: record._id }, { parentNotifiedAt: new Date() });
      emailed++;
    } else {
      noEmail.push(`${student.firstName} ${student.lastName}`);
    }
  }

  let message = `Register saved for ${data.records.length} student${data.records.length === 1 ? "" : "s"}.`;
  if (emailed > 0) message += ` Emailed the parents of ${emailed} absent student${emailed === 1 ? "" : "s"}.`;
  if (noEmail.length > 0) message += ` No parent email on record for: ${noEmail.join(", ")}.`;
  res.json({ message });
});

// GET /api/attendance/report/class?classId=...&from=...&to=... — totals per student.
router.get("/report/class", requireRole("admin", "staff"), async (req, res) => {
  const classId = z.string().min(1, "Pick a class").parse(req.query.classId);
  const { from, to } = dateRange(req.query);
  const schoolClass = await SchoolClass.findById(classId).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");

  const records = await Attendance.find({ schoolClass: schoolClass._id, date: { $gte: from, $lte: to } }).lean();
  const countsByStudent = new Map<string, Counts>();
  for (const r of records) {
    const counts = countsByStudent.get(String(r.student)) ?? emptyCounts();
    counts[r.status as keyof Counts] += 1;
    countsByStudent.set(String(r.student), counts);
  }

  // Everyone now in the class, plus anyone who was marked in it during the range and has since moved.
  const students = await Student.find({
    $or: [{ schoolClass: schoolClass._id, status: "active" }, { _id: { $in: [...countsByStudent.keys()] } }],
  })
    .sort({ lastName: 1, firstName: 1 })
    .lean();

  res.json({
    className: `${className(schoolClass)} (${schoolClass.year})`,
    from,
    to,
    daysTaken: new Set(records.map((r) => r.date)).size,
    students: students.map((s) => {
      const counts = countsByStudent.get(String(s._id)) ?? emptyCounts();
      return { id: String(s._id), admissionNo: s.admissionNo, name: fullName(s), ...counts, rate: attendanceRate(counts) };
    }),
  });
});

// GET /api/attendance/report/student/:studentId?from=...&to=... — one student's totals and the days she missed.
// Staff and admins see any student; students see themselves; parents see their daughters.
router.get("/report/student/:studentId", async (req, res) => {
  const user = req.user!;
  const { from, to } = dateRange(req.query);
  const student = await Student.findById(req.params.studentId).catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");

  const isOwn =
    (user.role === "student" && String(student.user) === String(user._id)) ||
    (user.role === "parent" && student.parents.some((p) => String(p) === String(user._id)));
  if (user.role !== "admin" && user.role !== "staff" && !isOwn) {
    throw new ApiError(403, "You can only see your own attendance.");
  }

  const records = await Attendance.find({ student: student._id, date: { $gte: from, $lte: to } })
    .sort({ date: -1 })
    .populate("schoolClass", "grade stream year")
    .lean();
  const counts = emptyCounts();
  for (const r of records) counts[r.status as keyof Counts] += 1;

  res.json({
    student: { id: String(student._id), admissionNo: student.admissionNo, name: fullName(student) },
    from,
    to,
    counts,
    rate: attendanceRate(counts),
    // Only the days she wasn't simply present; present days are just counted.
    days: records
      .filter((r) => r.status !== "present")
      .map((r) => {
        const c = r.schoolClass as unknown as { grade: number; stream: string } | null;
        return { date: r.date, status: r.status, note: r.note ?? undefined, className: c ? className(c) : undefined };
      }),
  });
});

export default router;
