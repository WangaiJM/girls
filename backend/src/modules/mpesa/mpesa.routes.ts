// M-Pesa in the portal: send a prompt (STK Push) and follow it, and the bursar's lists of
// prompts and paybill payments, with assigning those whose account number matched no student.
import { randomBytes } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env, mpesaMode } from "../../config/env.js";
import { isFinanceUser, requireAuth, requireFinance } from "../../middleware/auth.js";
import { canUseMpesa } from "./mpesaAccess.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  type NamedStudent,
  balanceOf,
  checkCanSee,
  emailReceipt,
  findStudentOr404,
  fullName,
  isDuplicateKey,
  ksh,
  recordPayment,
} from "../fees/feeHelpers.js";
import { Payment } from "../fees/payment.model.js";
import { darajaTimestamp } from "./daraja.js";
import { SIMULATE_CANCEL_PHONE, checkPrompt, displayPhone, normalisePhone, receivePaybillPayment, startPrompt } from "./mpesa.js";
import { MpesaPrompt, MpesaTransaction, PAYBILL_STATUSES, PROMPT_STATUSES } from "./mpesa.model.js";
import { namesFor, type ShowName } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth);

// While M-Pesa is for the super admin only (see mpesaAccess.ts), everyone else is told it is off.
router.use((req, res, next) => {
  if (canUseMpesa(req.user)) return next();
  if (req.method === "GET" && req.path === "/status") {
    res.json({ mode: "off" });
    return;
  }
  throw new ApiError(404, "M-Pesa payments aren't switched on yet.");
});

// M-Pesa's limit for one payment.
const MAX_AMOUNT = 250_000;

const promptSchema = z.object({
  studentId: z.string().min(1, "Choose the student"),
  phone: z.string().trim().min(1, "Enter the phone number to send the prompt to"),
  amount: z
    .number("Enter the amount")
    .int("Enter whole shillings")
    .min(1, "Enter the amount")
    .max(MAX_AMOUNT, `M-Pesa takes at most ${ksh(MAX_AMOUNT)} in one payment`),
});

// Each user may send a few prompts at a time, so nobody can flood a phone with PIN requests.
const promptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => String(req.user?._id),
  handler: (_req, _res, next) => next(new ApiError(429, "Too many prompts sent. Please wait a few minutes and try again.")),
});

type StudentRef = ({ _id: unknown; admissionNo: string } & NamedStudent) | null;
const studentRef = (s: StudentRef) => (s ? { id: String(s._id), admissionNo: s.admissionNo, name: fullName(s) } : undefined);
const receiptOf = (p: unknown) => (p && typeof p === "object" && "receiptNo" in p ? String(p.receiptNo) : undefined);

type PromptLike = {
  _id: unknown;
  student: unknown;
  phone: string;
  amount: number;
  status: string;
  resultDesc?: string | null;
  mpesaCode?: string | null;
  payment?: unknown;
  requestedByName?: string | null;
  simulated?: boolean | null;
  createdAt: Date;
};

function promptView(p: PromptLike, showName: ShowName) {
  return {
    id: String(p._id),
    student: studentRef(p.student as StudentRef),
    phone: displayPhone(p.phone),
    amount: p.amount,
    status: p.status,
    resultDesc: p.resultDesc ?? undefined,
    mpesaCode: p.mpesaCode ?? undefined,
    receiptNo: receiptOf(p.payment),
    requestedByName: showName(p.requestedByName),
    simulated: Boolean(p.simulated),
    createdAt: p.createdAt,
  };
}

type TransactionLike = {
  _id: unknown;
  transId: string;
  amount: number;
  account?: string | null;
  payerName?: string | null;
  date: string;
  status: string;
  student?: unknown;
  payment?: unknown;
  resolvedByName?: string | null;
  note?: string | null;
  simulated?: boolean | null;
  createdAt: Date;
};

function transactionView(t: TransactionLike, showName: ShowName) {
  return {
    id: String(t._id),
    mpesaCode: t.transId,
    amount: t.amount,
    account: t.account ?? "",
    payerName: t.payerName ?? undefined,
    date: t.date,
    status: t.status,
    student: studentRef(t.student as StudentRef),
    receiptNo: receiptOf(t.payment),
    resolvedByName: showName(t.resolvedByName),
    note: t.note ?? undefined,
    simulated: Boolean(t.simulated),
    createdAt: t.createdAt,
  };
}

const studentFields = "admissionNo firstName middleName lastName";

async function loadPrompt(id: unknown) {
  return MpesaPrompt.findById(id).populate("student", studentFields).populate("payment", "receiptNo").lean();
}

// GET /api/mpesa/status — whether M-Pesa payments are on, and the paybill to show parents.
router.get("/status", (_req, res) => {
  res.json({
    mode: mpesaMode,
    paybill: mpesaMode === "off" ? undefined : env.MPESA_SHORTCODE,
    testCancelPhone: mpesaMode === "simulate" ? displayPhone(SIMULATE_CANCEL_PHONE) : undefined,
  });
});

// POST /api/mpesa/prompts { studentId, phone, amount } — send the PIN prompt to a phone.
// Parents for their daughters, a student for herself, finance users for anyone.
router.post("/prompts", promptLimiter, async (req, res) => {
  const data = promptSchema.parse(req.body);
  const student = await findStudentOr404(data.studentId);
  checkCanSee(req.user!, student);

  const phone = normalisePhone(data.phone);
  if (!phone) throw new ApiError(400, "Enter a Safaricom number, e.g. 0712 345 678.");

  const prompt = await startPrompt({ student, phone, amount: data.amount, user: req.user! });
  res.status(201).json({
    prompt: promptView((await loadPrompt(prompt._id))!, await namesFor(req.user)),
    message: `Prompt sent to ${displayPhone(phone)}. Enter the M-Pesa PIN on that phone to pay ${ksh(data.amount)}.`,
  });
});

// GET /api/mpesa/prompts/:id — how a prompt is going. Asks Safaricom if it's taking a while.
router.get("/prompts/:id", async (req, res) => {
  const found = await MpesaPrompt.findById(req.params.id).catch(() => null);
  if (!found) throw new ApiError(404, "Prompt not found.");
  if (!isFinanceUser(req.user!) && String(found.requestedBy) !== String(req.user!._id)) {
    throw new ApiError(403, "You can only follow prompts you sent.");
  }
  await checkPrompt(found._id);
  res.json({ prompt: promptView((await loadPrompt(found._id))!, await namesFor(req.user)) });
});

// GET /api/mpesa/prompts?status=pending — the latest prompts, for the bursar.
router.get("/prompts", requireFinance, async (req, res) => {
  const filter: Record<string, unknown> = {};
  const status = z.enum(PROMPT_STATUSES).optional().catch(undefined).parse(req.query.status);
  if (status) filter.status = status;
  const prompts = await MpesaPrompt.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate("student", studentFields)
    .populate("payment", "receiptNo")
    .lean();
  const showName = await namesFor(req.user);
  res.json({ prompts: prompts.map((p) => promptView(p, showName)) });
});

// GET /api/mpesa/paybill?status=unmatched — payments made straight to the paybill.
router.get("/paybill", requireFinance, async (req, res) => {
  const filter: Record<string, unknown> = {};
  const status = z.enum([...PAYBILL_STATUSES, "all"]).catch("unmatched").parse(req.query.status ?? "unmatched");
  if (status !== "all") filter.status = status;
  const transactions = await MpesaTransaction.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("student", studentFields)
    .populate("payment", "receiptNo")
    .lean();
  const showName = await namesFor(req.user);
  res.json({
    transactions: transactions.map((t) => transactionView(t, showName)),
    unmatched: await MpesaTransaction.countDocuments({ status: "unmatched" }),
  });
});

// POST /api/mpesa/paybill/:id/assign { studentId } — record an unmatched (or set-aside) payment for a student.
router.post("/paybill/:id/assign", requireFinance, async (req, res) => {
  const { studentId } = z.object({ studentId: z.string().min(1, "Choose the student") }).parse(req.body);
  const student = await findStudentOr404(studentId);
  const user = req.user!;
  const userName = `${user.firstName} ${user.lastName}`;

  const current = await MpesaTransaction.findById(req.params.id).catch(() => null);
  if (!current) throw new ApiError(404, "Payment not found.");
  if (current.amount < 1) throw new ApiError(400, "This payment has no amount to record.");

  // Claim it, so two people assigning at once can't record it twice.
  const tx = await MpesaTransaction.findOneAndUpdate(
    { _id: current._id, status: { $in: ["unmatched", "set-aside"] } },
    { $set: { status: "matched", student: student._id, resolvedByName: userName, resolvedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!tx) throw new ApiError(409, "This payment has already been recorded for a student.");

  let payment;
  try {
    payment = await recordPayment({
      studentId: student._id,
      amount: tx.amount,
      method: "mpesa",
      reference: tx.transId,
      date: tx.date,
      note: `Paybill, account "${tx.account ?? ""}"${tx.payerName ? `, paid by ${tx.payerName}` : ""}; matched by hand`,
      recordedBy: user._id,
      recordedByName: userName,
    });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    // Someone already typed this code in on a student's page.
    const recorded = await Payment.findOne({ method: "mpesa", reference: tx.transId, isVoid: false });
    tx.set({ student: recorded?.student, payment: recorded?._id, note: "Was already recorded by hand." });
    await tx.save();
    throw new ApiError(409, `M-Pesa code ${tx.transId} was already recorded on receipt ${recorded?.receiptNo ?? "another receipt"}, so it is now marked as matched.`);
  }
  tx.payment = payment._id;
  tx.set("note", undefined);
  await tx.save();
  const emailedTo = await emailReceipt(student, payment, await balanceOf(student._id));

  res.json({
    message:
      `${ksh(tx.amount)} recorded for ${fullName(student)} on receipt ${payment.receiptNo}.` +
      (emailedTo > 0 ? " The receipt was emailed to her parents." : ""),
  });
});

// POST /api/mpesa/paybill/:id/set-aside { reason } — not a fee payment (e.g. sent to the wrong paybill).
router.post("/paybill/:id/set-aside", requireFinance, async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(1, "Say why it is set aside").max(300) }).parse(req.body);
  const tx = await MpesaTransaction.findOneAndUpdate(
    { _id: req.params.id, status: "unmatched" },
    { $set: { status: "set-aside", note: reason, resolvedByName: `${req.user!.firstName} ${req.user!.lastName}`, resolvedAt: new Date() } },
    { returnDocument: "after" },
  ).catch(() => null);
  if (!tx) throw new ApiError(400, "Only an unmatched payment can be set aside.");
  res.json({ message: `${tx.transId} set aside.` });
});

// POST /api/mpesa/paybill/simulate { account, amount, payerName? } — test mode only: pretend a
// parent paid to the paybill, to try out matching and the unmatched list.
router.post("/paybill/simulate", requireFinance, async (req, res) => {
  if (mpesaMode !== "simulate") throw new ApiError(400, "Paybill payments can only be simulated in test mode.");
  const data = z
    .object({
      account: z.string().trim().max(40),
      amount: z.number("Enter the amount").int("Enter whole shillings").min(1, "Enter the amount").max(MAX_AMOUNT),
      payerName: z.string().trim().max(60).optional(),
    })
    .parse(req.body);

  const tx = await receivePaybillPayment(
    {
      TransID: `SIM${randomBytes(4).toString("hex").toUpperCase().slice(0, 7)}`,
      TransTime: darajaTimestamp(),
      TransAmount: String(data.amount),
      BusinessShortCode: env.MPESA_SHORTCODE,
      BillRefNumber: data.account,
      FirstName: data.payerName || "Test",
    },
    true,
  );
  if (!tx) throw new ApiError(500, "The test payment was not saved.");
  res.status(201).json({
    message:
      tx.status === "matched"
        ? `Test payment ${tx.transId} of ${ksh(tx.amount)} was matched to account ${data.account} and recorded.`
        : `Test payment ${tx.transId} matched no student, so it is waiting below.`,
  });
});

export default router;
