// Fee reminders: email the parents of every current student who owes at least a chosen amount.
// planReminders() changes nothing (the preview); sendReminders() saves a FeeReminder and queues
// the emails as one bulk mailing. Reminders can be sent at most once every 7 days.
import { ApiError } from "../../utils/ApiError.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { fullName, ksh, totalsByStudent } from "./feeHelpers.js";
import { FeeReminder } from "./feeReminder.model.js";
import { sendEmail } from "../../services/mailer.js";
import { namesFor } from "../users/hiddenUsers.js";

export const REMINDER_WAIT_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export type ReminderRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  className: string;
  balance: number;
  parents: number; // how many parents can be emailed (active, with an email address)
};

export async function planReminders(minBalance: number) {
  const students = await Student.find({ status: "active" }).sort({ lastName: 1, firstName: 1 }).lean();
  const totals = await totalsByStudent(students.map((s) => s._id));
  const owing = students
    .map((s) => {
      const t = totals.get(String(s._id));
      return { student: s, balance: t ? t.invoiced - t.paid : 0 };
    })
    .filter((row) => row.balance > 0 && row.balance >= minBalance);

  const parentIds = owing.flatMap((row) => row.student.parents ?? []);
  const reachable = new Set(
    (await User.find({ _id: { $in: parentIds }, isActive: true, email: { $exists: true, $ne: "" } }).select("_id").lean()).map((p) =>
      String(p._id),
    ),
  );
  const classes = new Map(
    (await SchoolClass.find({ _id: { $in: owing.map((row) => row.student.schoolClass).filter(Boolean) } }).lean()).map((c) => [
      String(c._id),
      className(c),
    ]),
  );

  const rows: ReminderRow[] = owing.map(({ student, balance }) => ({
    studentId: String(student._id),
    admissionNo: student.admissionNo,
    name: fullName(student),
    className: classes.get(String(student.schoolClass)) ?? "",
    balance,
    parents: (student.parents ?? []).filter((p) => reachable.has(String(p))).length,
  }));
  return { rows, owing };
}

// The latest sending, and when reminders may be sent again (undefined = now).
export async function lastReminder(viewer: UserDoc) {
  const last = await FeeReminder.findOne().sort({ createdAt: -1 }).lean();
  if (!last) return { last: null, canSendAt: undefined };
  const next = last.createdAt.getTime() + REMINDER_WAIT_DAYS * DAY;
  return {
    last: { at: last.createdAt.toISOString(), by: (await namesFor(viewer))(last.sentByName) ?? "", students: last.students, emails: last.emails, minBalance: last.minBalance },
    canSendAt: next > Date.now() ? new Date(next).toISOString() : undefined,
  };
}

const kenyaDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long" });

export async function sendReminders(minBalance: number, by: UserDoc) {
  const { canSendAt } = await lastReminder(by);
  if (canSendAt) throw new ApiError(429, `Fee reminders were sent less than ${REMINDER_WAIT_DAYS} days ago. You can send them again on ${kenyaDay(canSendAt)}.`);

  const { rows, owing } = await planReminders(minBalance);
  const emails = rows.reduce((sum, row) => sum + row.parents, 0);
  if (emails === 0) throw new ApiError(400, "No parent can be emailed: no current student owing that much has a parent with an email address.");

  // Saved before the emails, so two quick presses can't both send: the later one sees the earlier.
  const reminder = await FeeReminder.create({
    minBalance,
    students: rows.filter((row) => row.parents > 0).length,
    emails,
    sentBy: by._id,
    sentByName: `${by.firstName} ${by.lastName}`,
  });
  const earlier = await FeeReminder.findOne({
    _id: { $ne: reminder._id },
    createdAt: { $gt: new Date(reminder.createdAt.getTime() - REMINDER_WAIT_DAYS * DAY), $lte: reminder.createdAt },
  }).lean();
  if (earlier) {
    await reminder.deleteOne();
    throw new ApiError(429, "Fee reminders were just sent by someone else.");
  }

  const batch = String(reminder._id);
  for (const { student, balance } of owing) {
    const parents = await User.find({ _id: { $in: student.parents ?? [] }, isActive: true, email: { $exists: true, $ne: "" } })
      .select("firstName email")
      .lean();
    const name = fullName(student);
    for (const parent of parents) {
      await sendEmail({
        to: parent.email!,
        subject: `Fee reminder: ${name}`,
        category: "fee-reminder",
        bulk: true,
        batch,
        content: {
          greeting: `Dear ${parent.firstName},`,
          paragraphs: [
            `This is a friendly reminder that ${name} (${student.admissionNo}) has a school fees balance of ${ksh(balance)}.`,
            "You can pay by M-Pesa in the school portal, using her admission number as the account number. If you have paid in the last few days, thank you, and please ignore this reminder.",
          ],
          button: { label: "See the fee statement", path: "/portal/my-fees" },
        },
      });
    }
  }
  return { students: reminder.students, emails };
}
