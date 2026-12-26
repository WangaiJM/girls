// Fees: fee structures, invoices (one bill per student per term), payments and balances.
// The bursar, the principal and admins manage fees (requireFinance). Students see their own
// statement and parents their daughters'.
//
// A student's balance is everything invoiced minus everything paid (voided payments left out),
// over all years, so arrears and overpayments carry forward on their own.
import { Router } from "express";
import { z } from "zod";
import { isFinanceUser, requireAuth, requireFinance, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { todayInKenya } from "../attendance/attendance.model.js";
import { SchoolClass, className } from "../classes/schoolClass.model.js";
import { RESIDENCES, Student } from "../students/student.model.js";
import { FeeStructure, sumItems } from "./feeStructure.model.js";
import { Invoice, invoiceTotals } from "./invoice.model.js";
import {
  type NamedStudent,
  balanceOf,
  emailInvoice,
  checkCanSee,
  emailReceipt,
  escapeRegex,
  findStudentOr404,
  fullName,
  isDuplicateKey,
  isPromptId,
  ksh,
  methodNames,
  paymentView,
  recordPayment,
  totalsByStudent,
} from "./feeHelpers.js";
import { PAYMENT_METHODS, Payment } from "./payment.model.js";
import { lastReminder, planReminders, sendReminders } from "./feeReminders.js";
import { namesFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

const yearField = z.coerce.number().int().min(2020, "Enter a valid year").max(2100, "Enter a valid year");
const termField = z.coerce.number().int().min(1, "Term must be 1, 2 or 3").max(3, "Term must be 1, 2 or 3");
const itemsField = z
  .array(
    z.object({
      name: z.string().trim().min(1, "Every item needs a name"),
      amount: z
        .number("Enter an amount for every item")
        .int("Amounts are whole shillings")
        .min(0, "Amounts can't be negative")
        .max(10_000_000, "That amount is too large"),
    }),
  )
  .max(30, "Use at most 30 items");
const bursaryField = z
  .number("Enter the bursary as a number")
  .min(0, "The bursary must be between 0 and 100%")
  .max(100, "The bursary must be between 0 and 100%");

const structureSchema = z.object({
  year: yearField,
  term: termField,
  grade: z.coerce.number().int().min(10).max(12),
  residence: z.enum(RESIDENCES),
  items: itemsField,
});

const generateSchema = z.object({
  year: yearField,
  term: termField,
  studentId: z.string().optional(), // bill only this student
  dryRun: z.boolean(),
});

const invoiceEditSchema = z.object({
  items: itemsField,
  bursaryPercent: bursaryField,
  note: z.string().trim().max(500).optional(),
});

const paymentSchema = z.object({
  studentId: z.string().min(1, "Choose the student"),
  amount: z.number("Enter the amount").int("Enter whole shillings").min(1, "Enter the amount").max(10_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(40).optional(),
  date: z.iso.date("Enter the date it was paid"),
  note: z.string().trim().max(500).optional(),
  emailParents: z.boolean().optional(),
});

// ---- Helpers ----

// The Kenyan date ("YYYY-MM-DD") a moment falls on, e.g. when an invoice was made.
const kenyaDate = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });

function structureView(s: { _id: unknown; year: number; term: number; grade: number; residence: string; items: { name: string; amount: number }[] }) {
  const items = s.items.map((i) => ({ name: i.name, amount: i.amount }));
  return { id: String(s._id), year: s.year, term: s.term, grade: s.grade, residence: s.residence, items, total: sumItems(items) };
}

type InvoiceLike = {
  _id: unknown;
  year: number;
  term: number;
  grade: number;
  residence: string;
  items: { name: string; amount: number }[];
  bursaryPercent: number;
  bursaryAmount: number;
  total: number;
  note?: string | null;
  emailedAt?: Date | null;
  createdAt: Date;
};

// The bursar's "Email invoice" button can send the same invoice again only after this long,
// so pressing it repeatedly doesn't flood the parents (or use up the hourly email limit).
const INVOICE_EMAIL_WAIT = 60 * 60 * 1000;

function invoiceView(i: InvoiceLike) {
  return {
    id: String(i._id),
    year: i.year,
    term: i.term,
    grade: i.grade,
    residence: i.residence,
    items: i.items.map((item) => ({ name: item.name, amount: item.amount })),
    bursaryPercent: i.bursaryPercent,
    bursaryAmount: i.bursaryAmount,
    total: i.total,
    note: i.note ?? undefined,
    date: kenyaDate(i.createdAt),
    emailedAt: i.emailedAt?.toISOString(),
    // Set while the button must wait: when the invoice can be emailed again.
    canEmailAt:
      i.emailedAt && Date.now() - i.emailedAt.getTime() < INVOICE_EMAIL_WAIT
        ? new Date(i.emailedAt.getTime() + INVOICE_EMAIL_WAIT).toISOString()
        : undefined,
  };
}

// ---- Fee structures ----

// GET /api/fees/structures?year=2027
router.get("/structures", requireFinance, async (req, res) => {
  const year = yearField.parse(req.query.year);
  const structures = await FeeStructure.find({ year }).sort({ term: 1, grade: 1, residence: 1 }).lean();
  res.json({ structures: structures.map(structureView) });
});

// PUT /api/fees/structures — save the items for one year + term + grade + day/boarding.
router.put("/structures", requireFinance, async (req, res) => {
  const data = structureSchema.parse(req.body);
  const structure = await FeeStructure.findOneAndUpdate(
    { year: data.year, term: data.term, grade: data.grade, residence: data.residence },
    { items: data.items },
    { upsert: true, returnDocument: "after", runValidators: true },
  ).lean();
  res.json({ structure: structureView(structure!) });
});

router.delete("/structures/:id", requireFinance, async (req, res) => {
  const deleted = await FeeStructure.findByIdAndDelete(req.params.id).catch(() => null);
  if (!deleted) throw new ApiError(404, "Fee structure not found.");
  res.json({ message: "Fee structure removed. Invoices already made from it are not changed." });
});

// POST /api/fees/structures/copy { fromYear, toYear } — start a new year from last year's fees.
// Structures the new year already has are left as they are.
router.post("/structures/copy", requireFinance, async (req, res) => {
  const { fromYear, toYear } = z.object({ fromYear: yearField, toYear: yearField }).parse(req.body);
  if (fromYear === toYear) throw new ApiError(400, "Pick two different years.");

  const source = await FeeStructure.find({ year: fromYear }).lean();
  if (source.length === 0) throw new ApiError(400, `There are no fee structures for ${fromYear} to copy.`);

  let copied = 0;
  for (const s of source) {
    const exists = await FeeStructure.exists({ year: toYear, term: s.term, grade: s.grade, residence: s.residence });
    if (exists) continue;
    await FeeStructure.create({ year: toYear, term: s.term, grade: s.grade, residence: s.residence, items: s.items });
    copied += 1;
  }
  res.json({ copied, message: `${copied} fee structure${copied === 1 ? "" : "s"} copied from ${fromYear}.` });
});

// ---- Invoices ----

type GenerateRow = {
  studentId: string;
  admissionNo: string;
  name: string;
  className: string;
  residence: string;
  action: "create" | "skip" | "missing";
  total?: number;
  message?: string;
};

// POST /api/fees/invoices/generate { year, term, dryRun, studentId? }
// Bills every active student placed in a class of that year (or just one student) from the
// fee structure for her grade and day/boarding. Students already billed for the term are skipped.
// Send dryRun: true first to preview.
router.post("/invoices/generate", requireFinance, async (req, res) => {
  const data = generateSchema.parse(req.body);

  const classes = await SchoolClass.find({ year: data.year }).lean();
  const classById = new Map(classes.map((c) => [String(c._id), c]));

  const studentFilter: Record<string, unknown> = { schoolClass: { $in: classes.map((c) => c._id) } };
  if (data.studentId) {
    const student = await findStudentOr404(data.studentId);
    if (!student.schoolClass || !classById.has(String(student.schoolClass))) {
      throw new ApiError(400, `She isn't in a ${data.year} class, so she can't be billed for ${data.year}.`);
    }
    studentFilter._id = student._id;
  } else {
    studentFilter.status = "active";
  }
  const students = await Student.find(studentFilter).sort({ lastName: 1, firstName: 1 }).lean();

  // Active students with no class this year can't be billed; the page tells the bursar how many.
  const unplaced = data.studentId
    ? 0
    : await Student.countDocuments({ status: "active", schoolClass: { $nin: classes.map((c) => c._id) } });

  const structures = await FeeStructure.find({ year: data.year, term: data.term }).lean();
  const structureByKey = new Map(structures.map((s) => [`${s.grade}|${s.residence}`, s]));
  const billed = new Set(
    (await Invoice.find({ year: data.year, term: data.term, student: { $in: students.map((s) => s._id) } }).distinct("student")).map(String),
  );

  const rows: GenerateRow[] = [];
  const toCreate: Record<string, unknown>[] = [];
  for (const s of students) {
    const schoolClass = classById.get(String(s.schoolClass))!;
    const residence = s.residence ?? "day";
    const row: GenerateRow = {
      studentId: String(s._id),
      admissionNo: s.admissionNo,
      name: fullName(s),
      className: className(schoolClass),
      residence,
      action: "create",
    };
    rows.push(row);

    if (billed.has(String(s._id))) {
      row.action = "skip";
      row.message = "Already billed for this term.";
      continue;
    }
    const structure = structureByKey.get(`${schoolClass.grade}|${residence}`);
    if (!structure || structure.items.length === 0) {
      row.action = "missing";
      row.message = `No ${residence} fees set for Grade ${schoolClass.grade}, Term ${data.term} ${data.year}.`;
      continue;
    }

    const items = structure.items.map((i) => ({ name: i.name, amount: i.amount }));
    const bursaryPercent = s.bursaryPercent ?? 0;
    const { bursaryAmount, total } = invoiceTotals(items, bursaryPercent);
    row.total = total;
    if (bursaryPercent > 0) row.message = `${bursaryPercent}% bursary`;
    toCreate.push({
      student: s._id,
      year: data.year,
      term: data.term,
      grade: schoolClass.grade,
      residence,
      items,
      bursaryPercent,
      bursaryAmount,
      total,
      createdBy: req.user!._id,
    });
  }

  // Every new invoice is emailed to her parents. A whole-school billing is one mailing in the Email Log.
  let emailed = 0;
  const batch = data.studentId ? undefined : `invoices-${data.year}-${data.term}-${Date.now()}`;
  const studentById = new Map(students.map((s) => [String(s._id), s]));
  if (!data.dryRun) {
    for (const invoice of toCreate) {
      let saved;
      try {
        saved = await Invoice.create(invoice);
      } catch {
        // Most likely someone billed her a moment ago (one invoice per term is enforced).
        const row = rows.find((r) => r.studentId === String(invoice.student) && r.action === "create");
        if (row) {
          row.action = "skip";
          row.message = "Not saved: she may have just been billed. Check her statement.";
        }
        continue;
      }
      const student = studentById.get(String(saved.student))!;
      const sentTo = await emailInvoice(student, saved, await balanceOf(student._id), batch);
      if (sentTo > 0) await Invoice.updateOne({ _id: saved._id }, { emailedAt: new Date() });
      emailed += sentTo;
    }
  }

  const created = rows.filter((r) => r.action === "create");
  res.json({
    dryRun: data.dryRun,
    rows,
    summary: {
      create: created.length,
      skip: rows.filter((r) => r.action === "skip").length,
      missing: rows.filter((r) => r.action === "missing").length,
      unplaced,
      emailed,
      totalAmount: created.reduce((sum, r) => sum + (r.total ?? 0), 0),
    },
  });
});

// PATCH /api/fees/invoices/:id — change an invoice's items, bursary or note.
router.patch("/invoices/:id", requireFinance, async (req, res) => {
  const data = invoiceEditSchema.parse(req.body);
  const invoice = await Invoice.findById(req.params.id).catch(() => null);
  if (!invoice) throw new ApiError(404, "Invoice not found.");

  const { bursaryAmount, total } = invoiceTotals(data.items, data.bursaryPercent);
  invoice.set({ items: data.items, bursaryPercent: data.bursaryPercent, bursaryAmount, total });
  invoice.set("note", data.note || undefined);
  await invoice.save();
  res.json({ invoice: invoiceView(invoice) });
});

// POST /api/fees/invoices/:id/email — email the invoice to her parents again (at most once an hour).
router.post("/invoices/:id/email", requireFinance, async (req, res) => {
  const invoice = await Invoice.findById(req.params.id).catch(() => null);
  if (!invoice) throw new ApiError(404, "Invoice not found.");
  const student = await Student.findById(invoice.student).lean();
  if (!student) throw new ApiError(404, "Student not found.");

  // Claim the send in one step, so two quick presses can't both send.
  const now = new Date();
  const claimed = await Invoice.findOneAndUpdate(
    {
      _id: invoice._id,
      $or: [{ emailedAt: { $exists: false } }, { emailedAt: null }, { emailedAt: { $lte: new Date(now.getTime() - INVOICE_EMAIL_WAIT) } }],
    },
    { emailedAt: now },
  );
  if (!claimed) {
    // Read it again: another press may have sent it a moment ago.
    const latest = (await Invoice.findById(invoice._id).select("emailedAt").lean())?.emailedAt ?? now;
    const again = new Date(latest.getTime() + INVOICE_EMAIL_WAIT);
    const time = again.toLocaleTimeString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
    throw new ApiError(429, `This invoice was emailed less than an hour ago. You can send it again after ${time}.`);
  }

  const sentTo = await emailInvoice(student, invoice, await balanceOf(student._id));
  if (sentTo === 0) {
    // Nothing went out, so don't make the bursar wait.
    await Invoice.updateOne({ _id: invoice._id }, invoice.emailedAt ? { emailedAt: invoice.emailedAt } : { $unset: { emailedAt: 1 } });
    throw new ApiError(400, "She has no parent with an email address (and a login switched on), so there is no one to email.");
  }
  res.locals.auditLabel = `Term ${invoice.term} ${invoice.year}: ${fullName(student)}`;
  res.json({ message: `Term ${invoice.term} ${invoice.year} invoice emailed to ${sentTo} parent${sentTo === 1 ? "" : "s"}.` });
});

// DELETE /api/fees/invoices/:id — e.g. billed by mistake. Payments are kept (they stay as credit).
router.delete("/invoices/:id", requireFinance, async (req, res) => {
  const deleted = await Invoice.findByIdAndDelete(req.params.id).catch(() => null);
  if (!deleted) throw new ApiError(404, "Invoice not found.");
  res.json({ message: `Term ${deleted.term} ${deleted.year} invoice deleted.` });
});

// ---- Fee reminders ----

const minBalanceSchema = z.coerce.number().int().min(1, "The smallest balance must be at least Ksh 1").max(10_000_000);

// GET /api/fees/reminders/preview?minBalance=1000 — who would be reminded (changes nothing).
router.get("/reminders/preview", requireFinance, async (req, res) => {
  const minBalance = minBalanceSchema.parse(req.query.minBalance ?? 1);
  const { rows } = await planReminders(minBalance);
  res.json({ minBalance, rows, emails: rows.reduce((sum, row) => sum + row.parents, 0), ...(await lastReminder(req.user!)) });
});

// POST /api/fees/reminders { minBalance } — email the parents (at most once every 7 days).
router.post("/reminders", requireFinance, async (req, res) => {
  const { minBalance } = z.object({ minBalance: minBalanceSchema }).parse(req.body);
  const result = await sendReminders(minBalance, req.user!);
  res.locals.auditLabel = `${result.emails} emails, balances of ${ksh(minBalance)} or more`;
  res.json({
    message: `Fee reminders are on their way to ${result.emails} parent${result.emails === 1 ? "" : "s"} of ${result.students} student${result.students === 1 ? "" : "s"} (see the Email Log).`,
  });
});

// ---- Balances and statements ----

// GET /api/fees/balances?classId=&grade=&status=active&search=&owing=true
router.get("/balances", requireFinance, async (req, res) => {
  const { classId, grade, status, search, owing } = req.query;
  const filter: Record<string, unknown> = {};
  if (typeof classId === "string" && classId) filter.schoolClass = classId === "none" ? null : classId;
  if (typeof grade === "string" && grade) filter.grade = Number(grade);
  // Active students by default; "all" includes those who have left (who may still owe).
  if (status !== "all") filter.status = typeof status === "string" && status ? status : "active";
  if (typeof search === "string" && search.trim()) {
    filter.$and = search
      .trim()
      .split(/\s+/)
      .map((word) => {
        const pattern = new RegExp(escapeRegex(word), "i");
        return { $or: [{ firstName: pattern }, { middleName: pattern }, { lastName: pattern }, { admissionNo: pattern }] };
      });
  }

  const students = await Student.find(filter)
    .sort({ grade: 1, lastName: 1, firstName: 1 })
    .populate("schoolClass", "grade stream year")
    .lean()
    .catch(() => []);
  const totals = await totalsByStudent(students.map((s) => s._id));

  let rows = students.map((s) => {
    const t = totals.get(String(s._id)) ?? { invoiced: 0, paid: 0 };
    const c = s.schoolClass as unknown as { grade: number; stream: string; year: number } | null;
    return {
      studentId: String(s._id),
      admissionNo: s.admissionNo,
      name: fullName(s),
      className: c ? `${className(c)} (${c.year})` : undefined,
      residence: s.residence ?? "day",
      bursaryPercent: s.bursaryPercent ?? 0,
      status: s.status,
      invoiced: t.invoiced,
      paid: t.paid,
      balance: t.invoiced - t.paid,
    };
  });
  if (owing === "true") rows = rows.filter((r) => r.balance > 0);

  res.json({
    rows,
    summary: {
      students: rows.length,
      invoiced: rows.reduce((sum, r) => sum + r.invoiced, 0),
      paid: rows.reduce((sum, r) => sum + r.paid, 0),
      owing: rows.reduce((sum, r) => sum + Math.max(r.balance, 0), 0),
      credit: rows.reduce((sum, r) => sum + Math.max(-r.balance, 0), 0),
    },
  });
});

// GET /api/fees/mine — a student's own balance, or a parent's daughters'.
router.get("/mine", requireRole("student", "parent"), async (req, res) => {
  const filter = req.user!.role === "student" ? { user: req.user!._id } : { parents: req.user!._id };
  const students = await Student.find(filter).sort({ firstName: 1 }).lean();
  const totals = await totalsByStudent(students.map((s) => s._id));
  res.json({
    students: students.map((s) => {
      const t = totals.get(String(s._id)) ?? { invoiced: 0, paid: 0 };
      return { id: String(s._id), name: fullName(s), admissionNo: s.admissionNo, balance: t.invoiced - t.paid };
    }),
  });
});

// GET /api/fees/students/:id/statement — her invoices and payments, oldest first, with a running balance.
router.get("/students/:id/statement", async (req, res) => {
  const student = await Student.findById(req.params.id)
    .populate("schoolClass", "grade stream year")
    .lean()
    .catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");
  checkCanSee(req.user!, student);
  const finance = isFinanceUser(req.user!);

  const invoices = (await Invoice.find({ student: student._id }).sort({ year: 1, term: 1 }).lean()).map(invoiceView);
  // Voided payments are shown to the bursar only; to parents they would just be confusing.
  const paymentFilter: Record<string, unknown> = { student: student._id };
  if (!finance) paymentFilter.isVoid = false;
  const showName = await namesFor(req.user);
  const payments = (await Payment.find(paymentFilter).sort({ date: 1, createdAt: 1 }).lean()).map((p) => paymentView(p, showName));

  // One list of charges and payments by date; on the same day the charge comes first.
  const entries = [
    ...invoices.map((i) => ({ date: i.date, order: 0, description: `Term ${i.term} ${i.year} fees`, charge: i.total, payment: 0 })),
    ...payments
      .filter((p) => !p.isVoid)
      .map((p) => ({
        date: p.date,
        order: 1,
        description: `Payment ${p.receiptNo} (${methodNames[p.method] ?? p.method}${p.reference ? ` ${p.reference}` : ""})`,
        charge: 0,
        payment: p.amount,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  let running = 0;
  const lines = entries.map((e) => {
    running += e.charge - e.payment;
    return { date: e.date, description: e.description, charge: e.charge, payment: e.payment, balance: running };
  });

  const c = student.schoolClass as unknown as { grade: number; stream: string; year: number } | null;
  const invoiced = invoices.reduce((sum, i) => sum + i.total, 0);
  const paid = payments.filter((p) => !p.isVoid).reduce((sum, p) => sum + p.amount, 0);
  res.json({
    student: {
      id: String(student._id),
      admissionNo: student.admissionNo,
      name: fullName(student),
      className: c ? `${className(c)} (${c.year})` : undefined,
      grade: student.grade,
      residence: student.residence ?? "day",
      bursaryPercent: student.bursaryPercent ?? 0,
      status: student.status,
    },
    invoices,
    payments,
    lines,
    totals: { invoiced, paid, balance: invoiced - paid },
  });
});

// GET /api/fees/payments/:id/receipt — one payment as a printable receipt, with her balance
// straight after it (counted as on the statement: bills and payments up to that day, in order).
// The bursar can print any receipt, voided ones too (marked VOID); students and parents their own.
router.get("/payments/:id/receipt", async (req, res) => {
  const payment = await Payment.findById(req.params.id).lean().catch(() => null);
  if (!payment) throw new ApiError(404, "Receipt not found.");
  const student = await Student.findById(payment.student).populate("schoolClass", "grade stream year").lean();
  if (!student) throw new ApiError(404, "Receipt not found.");
  checkCanSee(req.user!, student);
  if (payment.isVoid && !isFinanceUser(req.user!)) throw new ApiError(404, "Receipt not found.");

  // Bills made on or before the payment day, minus payments up to and including this one.
  const invoices = await Invoice.find({ student: student._id }).select("total createdAt").lean();
  const billed = invoices.filter((i) => kenyaDate(i.createdAt) <= payment.date).reduce((sum, i) => sum + i.total, 0);
  const earlier = await Payment.find({
    student: student._id,
    isVoid: false,
    $or: [{ date: { $lt: payment.date } }, { date: payment.date, createdAt: { $lte: payment.createdAt } }],
  })
    .select("amount")
    .lean();
  const paid = earlier.reduce((sum, p) => sum + p.amount, 0);

  const c = student.schoolClass as unknown as { grade: number; stream: string; year: number } | null;
  const view = paymentView(payment, await namesFor(req.user));
  // Safaricom's prompt id means nothing to parents (the M-Pesa code replaces it when it arrives).
  if (view.reference && isPromptId(view.reference)) view.reference = undefined;
  res.json({
    payment: view,
    student: {
      id: String(student._id),
      admissionNo: student.admissionNo,
      name: fullName(student),
      className: c ? `${className(c)} (${c.year})` : `Grade ${student.grade}`,
    },
    // Left out for a voided payment: it never counted towards her balance.
    balanceAfter: payment.isVoid ? undefined : billed - paid,
  });
});

// PATCH /api/fees/students/:id/bursary { bursaryPercent } — used for her invoices from now on.
router.patch("/students/:id/bursary", requireFinance, async (req, res) => {
  const { bursaryPercent } = z.object({ bursaryPercent: bursaryField }).parse(req.body);
  const student = await findStudentOr404(req.params.id);
  res.locals.auditLabel = `${student.firstName} ${student.lastName} (${student.admissionNo})`; // for the audit log
  student.bursaryPercent = bursaryPercent;
  await student.save();
  res.json({
    bursaryPercent,
    message:
      "Bursary saved. It applies to new invoices; edit an existing invoice to change what she already owes.",
  });
});

// ---- Payments ----

// POST /api/fees/payments — record money received (cash, bank, M-Pesa paid to the paybill, cheque).
router.post("/payments", requireFinance, async (req, res) => {
  const data = paymentSchema.parse(req.body);
  const student = await findStudentOr404(data.studentId);
  if (data.date > todayInKenya()) throw new ApiError(400, "The payment date can't be in the future.");

  const reference = data.reference ? data.reference.toUpperCase() : undefined;
  if (data.method === "mpesa") {
    if (!reference) throw new ApiError(400, "Enter the M-Pesa code from the payment message (e.g. QGH7XK2LMN).");
    const used = await Payment.findOne({ method: "mpesa", reference, isVoid: false });
    if (used) throw new ApiError(409, `M-Pesa code ${reference} is already recorded on receipt ${used.receiptNo}.`);
  }

  const user = req.user!;
  let payment;
  try {
    payment = await recordPayment({
      studentId: student._id,
      amount: data.amount,
      method: data.method,
      reference,
      date: data.date,
      note: data.note,
      recordedBy: user._id,
      recordedByName: `${user.firstName} ${user.lastName}`,
    });
  } catch (err) {
    // Two people recording the same M-Pesa code at the same moment: the database refuses the second.
    if (isDuplicateKey(err)) {
      throw new ApiError(409, `M-Pesa code ${reference} is already recorded.`);
    }
    throw err;
  }

  res.locals.auditLabel = `Receipt ${payment.receiptNo}, ${student.firstName} ${student.lastName}`; // for the audit log
  const balance = await balanceOf(student._id);
  const emailedTo = data.emailParents ? await emailReceipt(student, payment, balance) : 0;

  res.status(201).json({
    payment: paymentView(payment, await namesFor(req.user)),
    balance,
    message:
      `Payment of ${ksh(payment.amount)} recorded on receipt ${payment.receiptNo}.` +
      (data.emailParents ? (emailedTo > 0 ? " The receipt was emailed to her parents." : " No parent email address to send the receipt to.") : ""),
  });
});

// GET /api/fees/payments?from=2027-01-01&to=2027-01-31&method=cash — money received in a period.
router.get("/payments", requireFinance, async (req, res) => {
  const today = todayInKenya();
  const from = z.iso.date().catch(`${today.slice(0, 7)}-01`).parse(req.query.from); // default: this month
  const to = z.iso.date().catch(today).parse(req.query.to);
  const filter: Record<string, unknown> = { date: { $gte: from, $lte: to } };
  if (typeof req.query.method === "string" && req.query.method) filter.method = req.query.method;

  const payments = await Payment.find(filter)
    .sort({ date: -1, createdAt: -1 })
    .populate("student", "admissionNo firstName middleName lastName")
    .lean();

  const showName = await namesFor(req.user);
  const byMethod: Record<string, number> = {};
  let total = 0;
  for (const p of payments) {
    if (p.isVoid) continue;
    total += p.amount;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
  }

  res.json({
    from,
    to,
    payments: payments.map((p) => {
      const s = p.student as unknown as ({ _id: unknown; admissionNo: string } & NamedStudent) | null;
      return {
        ...paymentView(p, showName),
        student: s ? { id: String(s._id), admissionNo: s.admissionNo, name: fullName(s) } : undefined,
      };
    }),
    summary: { count: payments.filter((p) => !p.isVoid).length, total, byMethod },
  });
});

// POST /api/fees/payments/:id/void { reason } — cancel a payment recorded by mistake.
router.post("/payments/:id/void", requireFinance, async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(1, "Say why the payment is being voided").max(300) }).parse(req.body);
  const payment = await Payment.findById(req.params.id).catch(() => null);
  if (!payment) throw new ApiError(404, "Payment not found.");
  if (payment.isVoid) throw new ApiError(400, "This payment is already voided.");

  payment.isVoid = true;
  payment.voidedAt = new Date();
  payment.voidedByName = `${req.user!.firstName} ${req.user!.lastName}`;
  payment.voidReason = reason;
  await payment.save();
  res.locals.auditLabel = `Receipt ${payment.receiptNo}`; // for the audit log
  res.json({ payment: paymentView(payment, await namesFor(req.user)), message: `Receipt ${payment.receiptNo} voided.` });
});

export default router;
