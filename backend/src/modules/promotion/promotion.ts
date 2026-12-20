// Year-end promotion: everyone in one year's classes moves on to the next year.
// Grade 10 → 11, 11 → 12, Grade 12 → graduated; students on the repeat list stay in their grade.
// Each student keeps her stream, e.g. Grade 10 Rose 2026 → Grade 11 Rose 2027.
import type { Types } from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { Attendance } from "../attendance/attendance.model.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import { TimetableEntry } from "../timetable/timetableEntry.model.js";
import { User } from "../users/user.model.js";
import { PromotionRun, type PromotionEntry } from "./promotionRun.model.js";

type ClassRecord = { _id: Types.ObjectId; grade: number; stream: string; year: number };
type StudentRecord = {
  _id: Types.ObjectId;
  admissionNo: string;
  firstName: string;
  lastName: string;
  grade: number;
  schoolClass?: Types.ObjectId | null;
  status: string;
  user?: Types.ObjectId | null;
};

// One student's line in the plan.
export type PlanRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  action: "promoted" | "repeated" | "graduated";
  fromGrade: number;
  fromClassId: string;
  fromClassName: string;
  toGrade: number;
  toStream?: string; // undefined for graduates (they leave their class as it was)
  toClassName?: string;
  toClassIsNew: boolean;
  userId?: string;
};

// Grade + stream, ignoring capitals, to match a class to next year's class.
function classKey(grade: number, stream: string) {
  return `${grade}|${stream.trim().toLowerCase()}`;
}

function fullName(s: { firstName: string; lastName: string }) {
  return `${s.firstName} ${s.lastName}`;
}

// Work out what would happen, without changing anything. Used for the preview and the real run.
export async function buildPlan(fromYear: number, repeatIds: string[]) {
  const toYear = fromYear + 1;
  const repeat = new Set(repeatIds);

  const fromClasses = (await SchoolClass.find({ year: fromYear }).lean()) as unknown as ClassRecord[];
  if (fromClasses.length === 0) throw new ApiError(400, `There are no classes for ${fromYear}.`);
  const classById = new Map(fromClasses.map((c) => [String(c._id), c]));

  const nextClasses = (await SchoolClass.find({ year: toYear }).lean()) as unknown as ClassRecord[];
  const nextByKey = new Map(nextClasses.map((c) => [classKey(c.grade, c.stream), c]));

  const students = (await Student.find({ status: "active", schoolClass: { $in: fromClasses.map((c) => c._id) } })
    .sort({ grade: 1, lastName: 1, firstName: 1 })
    .lean()) as unknown as StudentRecord[];

  const rows: PlanRow[] = [];
  const newClasses = new Map<string, { grade: number; stream: string }>(); // classes to create, by key

  for (const s of students) {
    const fromClass = classById.get(String(s.schoolClass))!;
    let action: PlanRow["action"] = "promoted";
    if (repeat.has(String(s._id))) action = "repeated";
    else if (s.grade >= 12) action = "graduated";

    const toGrade = action === "promoted" ? s.grade + 1 : s.grade;
    const row: PlanRow = {
      studentId: String(s._id),
      admissionNo: s.admissionNo,
      name: fullName(s),
      action,
      fromGrade: s.grade,
      fromClassId: String(fromClass._id),
      fromClassName: `${className(fromClass)} (${fromYear})`,
      toGrade,
      toClassIsNew: false,
      userId: s.user ? String(s.user) : undefined,
    };

    if (action !== "graduated") {
      const key = classKey(toGrade, fromClass.stream);
      const existing = nextByKey.get(key);
      row.toStream = existing ? existing.stream : fromClass.stream;
      row.toClassName = `${className({ grade: toGrade, stream: row.toStream })} (${toYear})`;
      if (!existing) {
        row.toClassIsNew = true;
        newClasses.set(key, { grade: toGrade, stream: fromClass.stream });
      }
    }
    rows.push(row);
  }

  // Active students who would be missed: no class, or still in a class from an earlier year.
  const olderClassIds = (await SchoolClass.find({ year: { $lt: fromYear } }).select("_id").lean()).map((c) => c._id);
  const missed = (await Student.find({
    status: "active",
    $or: [{ schoolClass: null }, { schoolClass: { $in: olderClassIds } }],
  })
    .sort({ grade: 1, lastName: 1 })
    .lean()) as unknown as StudentRecord[];

  // Students already placed in next year's classes (e.g. the new Grade 10 intake) aren't touched.
  const alreadyRun = await PromotionRun.findOne({ fromYear, undoneAt: null }).lean();

  return {
    fromYear,
    toYear,
    rows,
    newClasses: [...newClasses.values()].map((c) => ({ ...c, name: `${className(c)} (${toYear})` })),
    missed: missed.map((s) => ({ studentId: String(s._id), admissionNo: s.admissionNo, name: fullName(s), grade: s.grade })),
    alreadyRunAt: alreadyRun ? alreadyRun.createdAt : undefined,
  };
}

// Apply the plan: create missing classes, move the students, switch off graduates' logins, log it all.
export async function runPromotion(fromYear: number, repeatIds: string[], runBy: Types.ObjectId) {
  const plan = await buildPlan(fromYear, repeatIds);
  if (plan.alreadyRunAt) {
    throw new ApiError(409, `The ${fromYear} classes were already promoted. Undo that promotion first to run it again.`);
  }
  if (plan.rows.length === 0) throw new ApiError(400, `There are no active students in the ${fromYear} classes.`);

  // Next year's classes, creating the missing ones (no class teacher or subject teachers yet).
  const toClassIds = new Map<string, Types.ObjectId>();
  for (const c of (await SchoolClass.find({ year: plan.toYear }).lean()) as unknown as ClassRecord[]) {
    toClassIds.set(classKey(c.grade, c.stream), c._id);
  }
  const createdClasses: Types.ObjectId[] = [];
  for (const c of plan.newClasses) {
    const created = await SchoolClass.create({ grade: c.grade, stream: c.stream, year: plan.toYear });
    createdClasses.push(created._id);
    toClassIds.set(classKey(c.grade, c.stream), created._id);
  }

  // Only logins that are active now get switched off, so undo only switches those back on.
  const graduateLogins = plan.rows.filter((r) => r.action === "graduated" && r.userId).map((r) => r.userId!);
  const activeLogins = new Set(
    (await User.find({ _id: { $in: graduateLogins }, isActive: true }).select("_id").lean()).map((u) => String(u._id)),
  );

  const entries = plan.rows.map((r) => {
    const toClass = r.toStream ? toClassIds.get(classKey(r.toGrade, r.toStream)) : undefined;
    return {
      student: r.studentId,
      admissionNo: r.admissionNo,
      name: r.name,
      action: r.action,
      fromGrade: r.fromGrade,
      fromClass: r.fromClassId,
      fromClassName: r.fromClassName,
      fromStatus: "active",
      toGrade: r.toGrade,
      // Graduates stay linked to their last class, so her record still shows where she finished.
      toClass: toClass ?? r.fromClassId,
      toClassName: r.toClassName ?? r.fromClassName,
      toStatus: r.action === "graduated" ? "graduated" : "active",
      user: r.userId,
      loginDeactivated: r.action === "graduated" && !!r.userId && activeLogins.has(r.userId),
    };
  });

  // Save the log first: if anything below fails part-way, the run can still be undone.
  const run = await PromotionRun.create({ fromYear, toYear: plan.toYear, runBy, entries, createdClasses });

  await Student.bulkWrite(
    entries.map((e) => ({
      updateOne: {
        filter: { _id: e.student },
        update: { $set: { grade: e.toGrade, schoolClass: e.toClass, status: e.toStatus } },
      },
    })),
  );
  const loginsOff = entries.filter((e) => e.loginDeactivated).map((e) => e.user);
  if (loginsOff.length > 0) await User.updateMany({ _id: { $in: loginsOff } }, { isActive: false });

  return { run, summary: summarise(entries), createdCount: createdClasses.length };
}

// Put every student back as she was before the run. Only the most recent run can be undone,
// so runs are always undone in the reverse order they were made.
export async function undoPromotion(runId: unknown, undoneBy: Types.ObjectId) {
  const run = await PromotionRun.findById(runId).catch(() => null);
  if (!run) throw new ApiError(404, "Promotion not found.");
  if (run.undoneAt) throw new ApiError(400, "This promotion has already been undone.");

  const latest = await PromotionRun.findOne({ undoneAt: null }).sort({ createdAt: -1 });
  if (!latest || String(latest._id) !== String(run._id)) {
    throw new ApiError(400, "Only the most recent promotion can be undone. Undo the later one first.");
  }

  const entries = run.entries as unknown as PromotionEntry[];
  if (entries.length > 0) {
    await Student.bulkWrite(
      entries.map((e) => ({
        updateOne: {
          filter: { _id: e.student },
          update: { $set: { grade: e.fromGrade, schoolClass: e.fromClass, status: e.fromStatus } },
        },
      })),
    );
  }
  const loginsOn = entries.filter((e) => e.loginDeactivated && e.user).map((e) => e.user);
  if (loginsOn.length > 0) await User.updateMany({ _id: { $in: loginsOn } }, { isActive: true });

  // Remove the classes this run created, unless someone has since put students in them
  // (or taken registers in them, which would leave attendance pointing at a missing class).
  let removed = 0;
  let kept = 0;
  for (const classId of run.createdClasses) {
    if ((await Student.exists({ schoolClass: classId })) || (await Attendance.exists({ schoolClass: classId }))) {
      kept += 1;
      continue;
    }
    await TeachingAssignment.deleteMany({ schoolClass: classId });
    await TimetableEntry.deleteMany({ schoolClass: classId });
    await SchoolClass.deleteOne({ _id: classId });
    removed += 1;
  }

  run.undoneAt = new Date();
  run.undoneBy = undoneBy;
  await run.save();

  let message = `Promotion undone: ${entries.length} student${entries.length === 1 ? "" : "s"} put back.`;
  if (removed > 0) message += ` Removed ${removed} class${removed === 1 ? "" : "es"} it had created.`;
  if (kept > 0) {
    message += ` Kept ${kept} class${kept === 1 ? "" : "es"} it created, because ${kept === 1 ? "it now has" : "they now have"} other students or attendance.`;
  }
  return message;
}

// Counts per action, e.g. { promoted: 80, repeated: 2, graduated: 40 }.
export function summarise(entries: { action: string }[]) {
  const counts = { promoted: 0, repeated: 0, graduated: 0 };
  for (const e of entries) counts[e.action as keyof typeof counts] += 1;
  return counts;
}
