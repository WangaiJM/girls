// Helpers shared by the fee routes and M-Pesa: names and money in words, who may see a
// student's fees, balances, recording a payment and emailing its receipt.
import type { Types } from "mongoose";
import { isFinanceUser } from "../../middleware/auth.js";
import { sendEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { formatSchoolDate } from "../attendance/attendance.model.js";
import { Student } from "../students/student.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { Invoice } from "./invoice.model.js";
import { type PaymentMethod, Payment, nextReceiptNo } from "./payment.model.js";
import { type ShowName } from "../users/hiddenUsers.js";

export type NamedStudent = { firstName: string; middleName?: string | null; lastName: string };
export const fullName = (s: NamedStudent) => [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ");

// "Ksh 12,500"
export const ksh = (amount: number) => `Ksh ${amount.toLocaleString("en-KE")}`;

export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const methodNames: Record<string, string> = {
  cash: "Cash",
  bank: "Bank deposit",
  mpesa: "M-Pesa",
  cheque: "Cheque",
  other: "Other",
};

export async function findStudentOr404(id: unknown) {
  const student = await Student.findById(id).catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");
  return student;
}

// Finance users see every student; a student sees herself and a parent their daughters.
export function checkCanSee(user: UserDoc, student: { user?: unknown; parents: unknown[] }) {
  if (isFinanceUser(user)) return;
  const isOwn =
    (user.role === "student" && String(student.user) === String(user._id)) ||
    (user.role === "parent" && student.parents.some((p) => String(p) === String(user._id)));
  if (!isOwn) throw new ApiError(403, "You can only see your own fees.");
}

// Total invoiced and paid per student (by student id). Leave out ids for every student.
export async function totalsByStudent(studentIds?: Types.ObjectId[]) {
  const match = studentIds ? { student: { $in: studentIds } } : {};
  const invoiced = await Invoice.aggregate<{ _id: Types.ObjectId; sum: number }>([
    { $match: match },
    { $group: { _id: "$student", sum: { $sum: "$total" } } },
  ]);
  const paid = await Payment.aggregate<{ _id: Types.ObjectId; sum: number }>([
    { $match: { ...match, isVoid: false } },
    { $group: { _id: "$student", sum: { $sum: "$amount" } } },
  ]);

  const totals = new Map<string, { invoiced: number; paid: number }>();
  const entry = (id: Types.ObjectId) => {
    const key = String(id);
    if (!totals.has(key)) totals.set(key, { invoiced: 0, paid: 0 });
    return totals.get(key)!;
  };
  for (const row of invoiced) entry(row._id).invoiced = row.sum;
  for (const row of paid) entry(row._id).paid = row.sum;
  return totals;
}

export async function balanceOf(studentId: Types.ObjectId) {
  const totals = (await totalsByStudent([studentId])).get(String(studentId)) ?? { invoiced: 0, paid: 0 };
  return totals.invoiced - totals.paid;
}

export type PaymentLike = {
  _id: unknown;
  receiptNo: string;
  amount: number;
  method: string;
  reference?: string | null;
  date: string;
  note?: string | null;
  recordedByName?: string | null;
  isVoid: boolean;
  voidedAt?: Date | null;
  voidedByName?: string | null;
  voidReason?: string | null;
};

// `showName` comes from namesFor(viewer).
export function paymentView(p: PaymentLike, showName: ShowName) {
  return {
    id: String(p._id),
    receiptNo: p.receiptNo,
    amount: p.amount,
    method: p.method,
    reference: p.reference ?? undefined,
    date: p.date,
    note: p.note ?? undefined,
    recordedByName: showName(p.recordedByName),
    isVoid: p.isVoid,
    voidedAt: p.voidedAt ?? undefined,
    voidedByName: showName(p.voidedByName),
    voidReason: p.voidReason ?? undefined,
  };
}

// Saves a payment with the next receipt number. Every payment goes through here: those the
// bursar types in and those M-Pesa reports. A database error with code 11000 means the
// M-Pesa code is already recorded; callers decide what to do about that.
export async function recordPayment(data: {
  studentId: Types.ObjectId;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  date: string;
  note?: string;
  recordedBy?: Types.ObjectId;
  recordedByName: string;
}) {
  return Payment.create({
    receiptNo: await nextReceiptNo(),
    student: data.studentId,
    amount: data.amount,
    method: data.method,
    reference: data.reference,
    date: data.date,
    note: data.note || undefined,
    recordedBy: data.recordedBy,
    recordedByName: data.recordedByName,
  });
}

// Safaricom's id for a prompt ("WS_CO_…"), kept as a payment's reference until its M-Pesa code arrives.
// Meaningless to parents, so receipts leave it out.
export const isPromptId = (reference: string) => reference.startsWith("WS_CO_");

export const isDuplicateKey = (err: unknown) => (err as { code?: number }).code === 11000;

// Emails each parent with an email address a receipt for a payment. Returns how many were sent to.
export async function emailReceipt(
  student: { firstName: string; middleName?: string | null; lastName: string; admissionNo: string; parents: unknown[] },
  payment: PaymentLike,
  balance: number,
) {
  const parents = await Student.populate(student, { path: "parents", select: "firstName email" });
  const list = (parents.parents as unknown as { firstName: string; email?: string }[]).filter((p) => p.email);
  const name = fullName(student);
  const balanceLine =
    balance > 0 ? `Balance still due: ${ksh(balance)}` : balance < 0 ? `Credit carried forward: ${ksh(-balance)}` : "Fees fully paid. Thank you.";

  for (const parent of list) {
    await sendEmail({
      to: parent.email!,
      subject: `Fee receipt ${payment.receiptNo}: ${name}`,
      category: "fees",
      content: {
        greeting: `Dear ${parent.firstName},`,
        paragraphs: [
          `We have received a fee payment for ${name} (${student.admissionNo}).`,
          [
            ["Receipt number", payment.receiptNo],
            ["Amount", ksh(payment.amount)],
            [
              "Paid by",
              `${methodNames[payment.method] ?? payment.method}${payment.reference && !isPromptId(payment.reference) ? ` (${payment.reference})` : ""}`,
            ],
            ["Date", formatSchoolDate(payment.date)],
          ],
          balanceLine,
          "You can see the full fee statement in the school portal.",
        ],
        button: { label: "See the fee statement", path: "/portal/my-fees" },
      },
    });
  }
  return list.length;
}

// Emails each active parent with an email address the invoice for a newly billed term:
// its items, any bursary, the term's total and the whole balance now due. Returns how many it went to.
// A whole-school billing passes a batch, so its emails are one mailing in the Email Log and wait
// behind single emails (receipts, absences) in the queue.
export async function emailInvoice(
  student: { firstName: string; middleName?: string | null; lastName: string; admissionNo: string; parents?: unknown[] },
  invoice: { year: number; term: number; items: { name: string; amount: number }[]; bursaryPercent: number; bursaryAmount: number; total: number },
  balance: number,
  batch?: string,
) {
  const parents = await User.find({ _id: { $in: student.parents ?? [] }, isActive: true, email: { $exists: true, $ne: "" } })
    .select("firstName email")
    .lean();
  const name = fullName(student);
  const lines: [string, string][] = invoice.items.map((item) => [item.name, ksh(item.amount)]);
  if (invoice.bursaryAmount > 0) lines.push([`Bursary (${invoice.bursaryPercent}%)`, `- ${ksh(invoice.bursaryAmount)}`]);
  lines.push([`Total for Term ${invoice.term}`, ksh(invoice.total)]);
  const balanceLine =
    balance > 0
      ? `Total balance now due, including any earlier balance: ${ksh(balance)}`
      : balance < 0
        ? `Your earlier payments cover this term. Credit left: ${ksh(-balance)}`
        : "Your earlier payments cover this term in full.";

  for (const parent of parents) {
    await sendEmail({
      to: parent.email!,
      subject: `Term ${invoice.term} ${invoice.year} fee invoice: ${name}`,
      category: "fee-invoice",
      bulk: Boolean(batch),
      batch,
      content: {
        greeting: `Dear ${parent.firstName},`,
        paragraphs: [
          `Here are the fees for ${name} (${student.admissionNo}) for Term ${invoice.term} ${invoice.year}.`,
          lines,
          balanceLine,
          "You can pay by M-Pesa and see the full fee statement in the school portal. Please use her admission number as the account number.",
        ],
        button: { label: "See the fee statement", path: "/portal/my-fees" },
      },
    });
  }
  return parents.length;
}
