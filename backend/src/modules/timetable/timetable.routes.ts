// Bell times (the school day's periods) and class timetables.
// Admins edit both. Staff view any class; students and parents see their own class's timetable.
import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { Subject } from "../subjects/subject.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import type { UserDoc } from "../users/user.model.js";
import { BellSchedule, getPeriods, type Period } from "./bellSchedule.model.js";
import { DAYS, DAY_NAMES, TimetableEntry } from "./timetableEntry.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Times must look like 08:00");

const periodsSchema = z.object({
  periods: z
    .array(
      z.object({
        id: z.string().optional(), // missing for a new period
        name: z.string().trim().min(1, "Every period needs a name"),
        start: time,
        end: time,
        isBreak: z.boolean(),
      }),
    )
    .min(1, "Add at least one period"),
});

const slotSchema = z.object({
  day: z.number().refine((d) => DAYS.includes(d as 1), "Pick a day from Monday to Friday"),
  periodId: z.string().min(1, "Pick a period"),
  subjectId: z.string().optional(), // "" clears the slot
});

function periodView(p: Period) {
  return { id: String(p._id), name: p.name, start: p.start, end: p.end, isBreak: p.isBreak };
}

type EntryRecord = {
  _id: unknown;
  day: number;
  period: unknown;
  schoolClass: { _id: unknown; grade: number; stream: string; year: number } | null;
  subject: { _id: unknown; name: string } | null;
};

// Lessons matching the filter, each with its class, subject and (from Subject Teachers) teacher.
async function loadEntries(filter: Record<string, unknown>, viewer: UserDoc) {
  const entries = (await TimetableEntry.find(filter)
    .populate("schoolClass", "grade stream year")
    .populate("subject", "name")
    .lean()) as unknown as EntryRecord[];

  const assignmentFilter: Record<string, unknown> = { schoolClass: { $in: entries.map((e) => e.schoolClass?._id) } };
  const assignments = (await TeachingAssignment.find(assignmentFilter)
    .populate(personFor(viewer, "teacher"))
    .lean()) as unknown as { schoolClass: unknown; subject: unknown; teacher: { firstName: string; lastName: string } | null }[];
  const teacherByKey = new Map(
    assignments.map((a) => [`${String(a.schoolClass)}|${String(a.subject)}`, a.teacher ? `${a.teacher.firstName} ${a.teacher.lastName}` : undefined]),
  );

  return entries
    .filter((e) => e.schoolClass && e.subject) // skip any whose class or subject was deleted
    .map((e) => ({
      id: String(e._id),
      day: e.day,
      periodId: String(e.period),
      classId: String(e.schoolClass!._id),
      className: className(e.schoolClass!),
      subjectId: String(e.subject!._id),
      subjectName: e.subject!.name,
      teacherName: teacherByKey.get(`${String(e.schoolClass!._id)}|${String(e.subject!._id)}`),
    }));
}

// Students may see their own class's timetable; parents their daughters'. Staff and admins any.
async function checkCanViewClass(user: UserDoc, classId: unknown) {
  if (user.role === "admin" || user.role === "staff") return;
  const filter: Record<string, unknown> = { schoolClass: classId };
  if (user.role === "student") filter.user = user._id;
  else filter.parents = user._id;
  if (!(await Student.exists(filter).catch(() => null))) {
    throw new ApiError(403, "You can only see your own class's timetable.");
  }
}

// ---------- Bell times ----------

router.get("/periods", async (_req, res) => {
  res.json({ periods: (await getPeriods()).map(periodView) });
});

// PUT /api/timetable/periods — save the whole list. Periods keep their ids, so lessons stay put.
router.put("/periods", requireRole("admin"), async (req, res) => {
  const data = periodsSchema.parse(req.body);
  const current = await getPeriods();
  const currentIds = new Set(current.map((p) => String(p._id)));

  const periods = data.periods
    .map((p) => ({
      // Keep a known id; anything else is a new period.
      _id: p.id && currentIds.has(p.id) ? new Types.ObjectId(p.id) : new Types.ObjectId(),
      name: p.name,
      start: p.start,
      end: p.end,
      isBreak: p.isBreak,
    }))
    .sort((a, b) => a.start.localeCompare(b.start));

  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    if (p.end <= p.start) throw new ApiError(400, `${p.name} must end after it starts.`);
    const next = periods[i + 1];
    if (next && next.start < p.end) throw new ApiError(400, `${p.name} and ${next.name} overlap.`);
  }
  if (!periods.some((p) => !p.isBreak)) throw new ApiError(400, "Keep at least one lesson period.");

  // A period that has lessons on the timetable can't be removed or turned into a break.
  const lessonIds = new Set(periods.filter((p) => !p.isBreak).map((p) => String(p._id)));
  for (const old of current) {
    if (lessonIds.has(String(old._id))) continue;
    const used = await TimetableEntry.countDocuments({ period: old._id });
    if (used > 0) {
      throw new ApiError(
        400,
        `${old.name} has ${used} lesson${used === 1 ? "" : "s"} on class timetables. Clear them before removing it or making it a break.`,
      );
    }
  }

  await BellSchedule.updateOne({}, { periods }, { upsert: true });
  res.json({ message: "Bell times saved.", periods: (await getPeriods()).map(periodView) });
});

// ---------- Timetables ----------

// GET /api/timetable/mine — staff: the lessons they teach; students: their class; parents: each daughter's class.
router.get("/mine", async (req, res) => {
  const user = req.user!;
  const periods = (await getPeriods()).map(periodView);

  if (user.role === "admin" || user.role === "staff") {
    const assignments = await TeachingAssignment.find({ teacher: user._id }).lean();
    const entries =
      assignments.length === 0
        ? []
        : await loadEntries({ $or: assignments.map((a) => ({ schoolClass: a.schoolClass, subject: a.subject })) }, user);
    res.json({ periods, timetables: [{ title: "My lessons", showClass: true, entries }] });
    return;
  }

  const filter = user.role === "student" ? { user: user._id } : { parents: user._id };
  const students = await Student.find({ ...filter, status: "active", schoolClass: { $ne: null } })
    .populate("schoolClass", "grade stream year")
    .lean();
  const timetables = [];
  for (const s of students) {
    const schoolClass = s.schoolClass as unknown as { _id: unknown; grade: number; stream: string; year: number } | null;
    if (!schoolClass) continue;
    timetables.push({
      title: user.role === "parent" ? `${s.firstName} ${s.lastName} · ${className(schoolClass)}` : className(schoolClass),
      showClass: false,
      entries: await loadEntries({ schoolClass: schoolClass._id }, req.user!),
    });
  }
  res.json({ periods, timetables });
});

// GET /api/timetable/class/:classId — one class's timetable.
router.get("/class/:classId", async (req, res) => {
  await checkCanViewClass(req.user!, req.params.classId);
  const schoolClass = await SchoolClass.findById(req.params.classId).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");
  res.json({
    className: `${className(schoolClass)} (${schoolClass.year})`,
    periods: (await getPeriods()).map(periodView),
    entries: await loadEntries({ schoolClass: schoolClass._id }, req.user!),
  });
});

// PUT /api/timetable/class/:classId/slot { day, periodId, subjectId } — set or clear one lesson.
// Answers with a warning if the subject's teacher already has another class at that time.
router.put("/class/:classId/slot", requireRole("admin"), async (req, res) => {
  const data = slotSchema.parse(req.body);
  const schoolClass = await SchoolClass.findById(req.params.classId).catch(() => null);
  if (!schoolClass) throw new ApiError(404, "Class not found.");

  const period = (await getPeriods()).find((p) => String(p._id) === data.periodId);
  if (!period) throw new ApiError(400, "That period no longer exists. Reload the page.");
  if (period.isBreak) throw new ApiError(400, `${period.name} is a break, so it has no lessons.`);

  const slot = { schoolClass: schoolClass._id, day: data.day, period: period._id };
  if (!data.subjectId) {
    await TimetableEntry.deleteOne(slot);
    res.json({ message: "Lesson cleared." });
    return;
  }

  const subject = await Subject.findById(data.subjectId).catch(() => null);
  if (!subject) throw new ApiError(400, "That subject no longer exists.");
  await TimetableEntry.updateOne(slot, { subject: subject._id }, { upsert: true });

  // Clash check: does this subject's teacher teach another class in the same slot?
  let warning: string | undefined;
  const assignment = await TeachingAssignment.findOne({ schoolClass: schoolClass._id, subject: subject._id }).lean();
  if (assignment) {
    const theirLessons = await TeachingAssignment.find({ teacher: assignment.teacher }).lean();
    const others = await loadEntries({
      day: data.day,
      period: period._id,
      schoolClass: { $ne: schoolClass._id },
      $or: theirLessons.map((a) => ({ schoolClass: a.schoolClass, subject: a.subject })),
    }, req.user!);
    if (others.length > 0) {
      const o = others[0];
      warning = `Note: ${o.teacherName ?? "this teacher"} also teaches ${o.subjectName} to ${o.className} on ${DAY_NAMES[data.day]}, ${period.name}.`;
    }
  }

  res.json({ message: `${subject.name} set for ${DAY_NAMES[data.day]}, ${period.name}.`, warning });
});

export default router;
