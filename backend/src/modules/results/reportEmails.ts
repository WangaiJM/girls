// Emailing report cards to parents. The email only says the term's report card is ready and
// links to Results in the portal (login needed), so no marks sit in anyone's inbox.
// A class is included only when at least one of its term's assessments is released, because
// parents see released results only. A parent with two daughters gets one email naming both.
import { Types } from "mongoose";
import { sendEmail } from "../../services/mailer.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { Assessment } from "./assessment.model.js";
import { buildBroadsheet } from "./broadsheet.js";
import { ReportMailing } from "./reportMailing.model.js";
import { personFor } from "../users/hiddenUsers.js";

type ClassRecord = { _id: Types.ObjectId; grade: number; stream: string; year: number };
type Daughter = { id: string; name: string; className: string };
type Recipient = { email: string; firstName: string; daughters: Daughter[] };

// Who would get an email, and who can't be reached (so the office can fix their details first).
// Changes nothing. `classId` for one class; otherwise every class of `year`.
export async function planReportEmails(choice: { year: number; term: number; classId?: string }) {
  let classes: ClassRecord[];
  if (choice.classId) {
    const one = await SchoolClass.findById(choice.classId).lean().catch(() => null);
    classes = one ? [one] : [];
  } else {
    classes = await SchoolClass.find({ year: choice.year }).sort({ grade: 1, stream: 1 }).lean();
  }
  const year = classes[0]?.year ?? choice.year; // one class: its own year

  const classRows = [];
  const problems: (Daughter & { reason: string })[] = [];
  const recipients = new Map<string, Recipient>(); // by parent user id
  let studentsReached = 0;

  for (const schoolClass of classes) {
    const name = className(schoolClass);
    const released = Boolean(
      await Assessment.exists({ year: schoolClass.year, term: choice.term, grades: schoolClass.grade, released: true }),
    );
    if (!released) {
      classRows.push({ id: String(schoolClass._id), name, released, students: 0, reached: 0 });
      continue;
    }

    // The same students as the class marks report and the class PDF.
    const { rows } = await buildBroadsheet(schoolClass, { term: choice.term });
    const records = await Student.find({ _id: { $in: rows.map((r) => r.id) } }).select("parents").lean();
    const parentIds = records.flatMap((r) => r.parents ?? []);
    const parents = await User.find({ _id: { $in: parentIds } }).select("firstName email isActive emailBouncedAt").lean();

    let reached = 0;
    for (const row of rows) {
      const daughter = { id: row.id, name: row.name, className: name };
      if (row.status === "left" || row.status === "transferred") {
        problems.push({ ...daughter, reason: "Has left the school, so her parents are not emailed." });
        continue;
      }
      const record = records.find((r) => String(r._id) === row.id);
      const hers = parents.filter((p) => (record?.parents ?? []).some((id) => String(id) === String(p._id)));
      const usable = hers.filter((p) => p.isActive && p.email && !p.emailBouncedAt);
      if (usable.length === 0) {
        problems.push({ ...daughter, reason: noParentReason(hers) });
        continue;
      }
      reached += 1;
      for (const parent of usable) {
        const key = String(parent._id);
        const recipient = recipients.get(key) ?? { email: parent.email!, firstName: parent.firstName, daughters: [] };
        recipient.daughters.push(daughter);
        recipients.set(key, recipient);
      }
    }
    studentsReached += reached;
    classRows.push({ id: String(schoolClass._id), name, released, students: rows.length, reached });
  }

  return {
    year,
    term: choice.term,
    label: choice.classId ? (classRows[0]?.name ?? "") : "Whole school",
    classIds: classes.map((c) => c._id),
    classes: classRows,
    problems,
    recipients: [...recipients.values()],
    totals: { students: studentsReached, emails: recipients.size },
  };
}

export type ReportEmailPlan = Awaited<ReturnType<typeof planReportEmails>>;

function noParentReason(parents: { isActive?: boolean; email?: string | null; emailBouncedAt?: Date | null }[]) {
  if (parents.length === 0) return "No parent account is linked to her record.";
  if (parents.every((p) => !p.email)) return "Her parents' accounts have no email address.";
  if (parents.every((p) => !p.isActive)) return "Her parents' accounts are switched off.";
  return "Her parents' email addresses bounced before (fix them on the Users page).";
}

// Earlier mailings for the same term that covered any of these classes.
export async function earlierMailings(plan: ReportEmailPlan, viewer: UserDoc) {
  const earlier = await ReportMailing.find({ year: plan.year, term: plan.term, classes: { $in: plan.classIds } })
    .sort({ createdAt: -1 })
    .populate(personFor(viewer, "sentBy"))
    .lean();
  return earlier.map(mailingView);
}

type MailingRecord = {
  _id: Types.ObjectId;
  year: number;
  term: number;
  label: string;
  students?: number;
  emails?: number;
  createdAt?: Date;
  sentBy?: unknown;
};

export function mailingView(m: MailingRecord) {
  const by = m.sentBy as { firstName?: string; lastName?: string } | null | undefined;
  return {
    id: String(m._id),
    year: m.year,
    term: m.term,
    label: m.label,
    students: m.students ?? 0,
    emails: m.emails ?? 0,
    at: m.createdAt,
    by: by?.firstName ? [by.firstName, by.lastName].filter(Boolean).join(" ") : undefined,
  };
}

// Saves the mailing (its id is the emails' batch), then queues one email per parent.
// The queue sends them within the hourly limit, after single emails such as receipts.
export async function sendReportEmails(plan: ReportEmailPlan, sentBy: Types.ObjectId) {
  const mailing = await ReportMailing.create({
    year: plan.year,
    term: plan.term,
    classes: plan.classIds,
    label: plan.label,
    students: plan.totals.students,
    emails: plan.totals.emails,
    sentBy,
  });

  const when = `Term ${plan.term}, ${plan.year}`;
  const termValue = `${plan.year}-${plan.term}`;
  for (const recipient of plan.recipients) {
    recipient.daughters.sort((a, b) => a.name.localeCompare(b.name));
    const [first] = recipient.daughters;
    const one = recipient.daughters.length === 1;
    await sendEmail({
      to: recipient.email,
      category: "report-card",
      subject: one ? `Report card ready: ${first.name}, ${when}` : `Report cards ready: ${when}`,
      bulk: true,
      batch: mailing.id,
      content: {
        greeting: `Dear ${recipient.firstName},`,
        paragraphs: [
          one
            ? `The ${when} report card for ${first.name} (${first.className}) is ready in the school portal.`
            : `The ${when} report cards for your daughters are ready in the school portal:`,
          ...(one ? [] : [recipient.daughters.map((d): [string, string] => [d.name, d.className])]),
          "Log in to see the results and the teachers' remarks, and to download the report card as a PDF.",
          "If you can't log in, please contact the school office.",
        ],
        button: {
          label: one ? "Open the report card" : "Open the report cards",
          path: one ? `/portal/my-results?student=${first.id}&term=${termValue}` : `/portal/my-results?term=${termValue}`,
        },
      },
    });
  }
  return mailing;
}
