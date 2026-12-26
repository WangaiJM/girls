// M-Pesa payments: prompts (STK Push) and paybill payments (C2B) turned into fee payments.
//
// How a prompt ends: Safaricom posts the result to /api/payhooks/.../stk (settlePrompt), and the
// page waiting for it also asks Safaricom now and then (checkPrompt), so a lost result message
// doesn't leave the payment unrecorded. Whichever arrives first records the Payment; the other
// only fills in what's missing. Only the result message carries the M-Pesa code, so a payment
// recorded from a check is first saved with Safaricom's prompt id as its reference, and gets
// its M-Pesa code when the result message (or the paybill report) arrives.
import { randomBytes, randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { mpesaMode } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { todayInKenya } from "../attendance/attendance.model.js";
import { balanceOf, emailReceipt, escapeRegex, isDuplicateKey, recordPayment } from "../fees/feeHelpers.js";
import { Payment } from "../fees/payment.model.js";
import { Student } from "../students/student.model.js";
import { queryStkPush, sendStkPush } from "./daraja.js";
import { MpesaPrompt, MpesaTransaction } from "./mpesa.model.js";

// In test mode, prompts to this number are "cancelled", to try out the failed case.
export const SIMULATE_CANCEL_PHONE = "254700000000";

// "0712 345 678", "+254 712 345678", "712345678" → "254712345678". Null if it isn't a Kenyan mobile number.
export function normalisePhone(input: string) {
  const digits = input.replace(/[\s\-()]/g, "").replace(/^\+/, "");
  const match = /^(?:254|0)?([17]\d{8})$/.exec(digits);
  return match ? `254${match[1]}` : null;
}

// "254712345678" → "0712 345 678"
export function displayPhone(phone: string) {
  const local = `0${phone.slice(3)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

// Daraja's "20261221143000" (Kenyan time) → "2026-12-21". Today if it can't be read.
function dateFromDaraja(value: unknown) {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(String(value ?? ""));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : todayInKenya();
}

// After an automatic payment: email her parents the receipt (no one is there to tick a box).
async function sendReceipt(studentId: Types.ObjectId, payment: Parameters<typeof emailReceipt>[1]) {
  const student = await Student.findById(studentId);
  if (student) await emailReceipt(student, payment, await balanceOf(student._id));
}

// ---- Prompts (STK Push) ----

export async function startPrompt(data: {
  student: { _id: Types.ObjectId; admissionNo: string };
  phone: string;
  amount: number;
  user: { _id: Types.ObjectId; firstName: string; lastName: string; isSuperAdmin?: boolean | null };
}) {
  if (mpesaMode === "off") throw new ApiError(400, "M-Pesa payments are not switched on yet.");

  // A second prompt while the first is still on the phone screen only confuses the payer.
  const recent = await MpesaPrompt.exists({
    phone: data.phone,
    status: "pending",
    createdAt: { $gte: new Date(Date.now() - 60_000) },
  });
  if (recent) throw new ApiError(429, "A prompt was just sent to this phone. Answer it, or wait a minute and try again.");

  const accountRef = data.student.admissionNo;
  const sent =
    mpesaMode === "simulate"
      ? { checkoutRequestId: `SIM-${randomUUID()}`, merchantRequestId: undefined }
      : await sendStkPush({ phone: data.phone, amount: data.amount, accountRef });

  return MpesaPrompt.create({
    student: data.student._id,
    phone: data.phone,
    amount: data.amount,
    accountRef,
    checkoutRequestId: sent.checkoutRequestId,
    merchantRequestId: sent.merchantRequestId,
    simulated: mpesaMode === "simulate",
    requestedBy: data.user._id,
    // Left out for the super admin: it goes into the payment's note, which others read.
    requestedByName: data.user.isSuperAdmin ? undefined : `${data.user.firstName} ${data.user.lastName}`,
  });
}

// Called while someone is waiting on a prompt: settles it if Safaricom (or the test mode) has an answer.
export async function checkPrompt(promptId: Types.ObjectId) {
  const prompt = await MpesaPrompt.findById(promptId);
  if (!prompt || prompt.status !== "pending") return;
  const age = Date.now() - prompt.createdAt.getTime();

  if (prompt.simulated) {
    if (age < 6_000) return; // as if the parent took a few seconds to enter the PIN
    if (prompt.phone === SIMULATE_CANCEL_PHONE) {
      await settlePrompt(prompt.checkoutRequestId, { resultCode: 1032, resultDesc: "Request cancelled by user (test mode)" });
    } else {
      const code = `SIM${randomBytes(4).toString("hex").toUpperCase().slice(0, 7)}`;
      await settlePrompt(prompt.checkoutRequestId, { resultCode: 0, resultDesc: "Paid (test mode)", mpesaCode: code });
    }
    return;
  }

  // Give Safaricom's own result message time to arrive, and don't ask more than every 15 seconds.
  if (age < 20_000) return;
  if (prompt.lastCheckedAt && Date.now() - prompt.lastCheckedAt.getTime() < 15_000) return;
  prompt.lastCheckedAt = new Date();
  await prompt.save();

  const result = await queryStkPush(prompt.checkoutRequestId).catch((err) => {
    console.error("M-Pesa: prompt check failed", err);
    return { state: "pending" as const };
  });
  if (result.state === "done") {
    await settlePrompt(prompt.checkoutRequestId, { resultCode: result.resultCode, resultDesc: result.resultDesc });
  }
}

// Records how a prompt ended. Safe to call more than once for the same prompt.
// resultCode 0 = paid; 1032 = cancelled by the payer; others (wrong PIN, no money, timed out) = failed.
export async function settlePrompt(
  checkoutRequestId: string,
  result: { resultCode: number; resultDesc: string; mpesaCode?: string; transactionDate?: unknown },
) {
  const mpesaCode = result.mpesaCode?.trim().toUpperCase() || undefined;

  if (result.resultCode !== 0) {
    await MpesaPrompt.updateOne(
      { checkoutRequestId, status: "pending" },
      { status: result.resultCode === 1032 ? "cancelled" : "failed", resultCode: result.resultCode, resultDesc: result.resultDesc },
    );
    return;
  }

  // Claim the prompt, so only one caller records the payment.
  const claimed = await MpesaPrompt.findOneAndUpdate(
    { checkoutRequestId, status: "pending" },
    { $set: { status: "paid", resultCode: 0, resultDesc: result.resultDesc, ...(mpesaCode ? { mpesaCode } : {}) } },
    { returnDocument: "after" },
  );

  if (!claimed) {
    // Already paid (recorded from a check): the result message brings the M-Pesa code.
    if (!mpesaCode) return;
    const prompt = await MpesaPrompt.findOneAndUpdate(
      { checkoutRequestId, status: "paid", mpesaCode: { $exists: false } },
      { $set: { mpesaCode } },
      { returnDocument: "after" },
    );
    if (prompt?.payment) await fillInMpesaCode(prompt.payment, mpesaCode);
    return;
  }

  // The paybill report for this same payment was recorded first: link to it. (Checked before
  // saving, so no receipt number is used up and skipped.)
  if (mpesaCode) {
    const recorded = await Payment.findOne({ method: "mpesa", reference: mpesaCode, isVoid: false });
    if (recorded) {
      await MpesaPrompt.updateOne({ _id: claimed._id }, { payment: recorded._id });
      return;
    }
  }

  let payment;
  try {
    payment = await recordPayment({
      studentId: claimed.student,
      amount: claimed.amount,
      method: "mpesa",
      // Until the M-Pesa code is known, Safaricom's prompt id keeps the reference unique.
      reference: mpesaCode ?? claimed.checkoutRequestId,
      date: result.transactionDate ? dateFromDaraja(result.transactionDate) : todayInKenya(),
      note: `Paid from ${displayPhone(claimed.phone)} after a prompt sent by ${claimed.requestedByName ?? "the portal"}` +
        (claimed.simulated ? " (test mode)" : "") +
        (mpesaCode ? "" : ". M-Pesa code to follow."),
      recordedByName: "M-Pesa (automatic)",
    });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    // The paybill report for this same payment was recorded first: use that one.
    payment = await Payment.findOne({ method: "mpesa", reference: mpesaCode, isVoid: false });
    if (payment) await MpesaPrompt.updateOne({ _id: claimed._id }, { payment: payment._id });
    return;
  }
  await MpesaPrompt.updateOne({ _id: claimed._id }, { payment: payment._id });

  // The result message may have brought the code while this payment was being saved.
  if (!mpesaCode) {
    const fresh = await MpesaPrompt.findById(claimed._id).lean();
    if (fresh?.mpesaCode) await fillInMpesaCode(payment._id, fresh.mpesaCode);
  }

  await sendReceipt(claimed.student, payment);
}

// Puts the real M-Pesa code on a payment that was recorded before the code was known.
// If that code is already on another payment (the paybill report got there first, as its own
// payment), the same money was recorded twice, so this one is voided.
async function fillInMpesaCode(paymentId: Types.ObjectId, mpesaCode: string) {
  const payment = await Payment.findById(paymentId);
  if (!payment || payment.reference === mpesaCode) return;
  try {
    payment.reference = mpesaCode;
    payment.note = (payment.note ?? "").replace(". M-Pesa code to follow.", "");
    await payment.save();
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    const other = await Payment.findOne({ method: "mpesa", reference: mpesaCode, isVoid: false }).lean();
    await Payment.updateOne(
      { _id: paymentId },
      {
        isVoid: true,
        voidedAt: new Date(),
        voidedByName: "M-Pesa (automatic)",
        voidReason: `Recorded twice: the same M-Pesa payment ${mpesaCode} is on receipt ${other?.receiptNo ?? "another receipt"}.`,
      },
    );
  }
}

// ---- Paybill payments (C2B) ----

// The student an account number belongs to: her admission number, ignoring capitals and spaces.
export async function findStudentByAccount(account: string) {
  const cleaned = account.replace(/\s+/g, "");
  if (!cleaned) return null;
  return Student.findOne({ admissionNo: new RegExp(`^${escapeRegex(cleaned)}$`, "i") });
}

// Handles one paybill payment as Safaricom reports it (fields named as in Daraja's message).
// Saves it first, then records it for the student whose admission number was used as the
// account number, or leaves it unmatched for the bursar.
export async function receivePaybillPayment(body: Record<string, unknown>, simulated = false) {
  const transId = String(body.TransID ?? "").trim().toUpperCase();
  if (!transId) return null;
  if (await MpesaTransaction.exists({ transId })) return null; // Safaricom sent it again

  const account = String(body.BillRefNumber ?? "").trim();
  const amount = Math.round(Number(body.TransAmount) || 0);
  const payerName = [body.FirstName, body.MiddleName, body.LastName].filter((n) => typeof n === "string" && n).join(" ");
  let tx;
  try {
    tx = await MpesaTransaction.create({
      transId,
      amount,
      account,
      payerName,
      phone: body.MSISDN ? String(body.MSISDN) : undefined,
      date: dateFromDaraja(body.TransTime),
      transTime: body.TransTime ? String(body.TransTime) : undefined,
      shortCode: body.BusinessShortCode ? String(body.BusinessShortCode) : undefined,
      simulated,
      status: "unmatched",
    });
  } catch (err) {
    if (isDuplicateKey(err)) return null; // the same report arriving twice at once
    throw err;
  }

  // A prompt payment can be reported here too. Already recorded with this code: just link it.
  const existing = await Payment.findOne({ method: "mpesa", reference: transId, isVoid: false });
  if (existing) {
    tx.set({ status: "matched", student: existing.student, payment: existing._id, note: "Already recorded from a prompt." });
    await tx.save();
    return tx;
  }
  // ... or recorded from a check, still waiting for its M-Pesa code: this is that code.
  const promptWaiting = await MpesaPrompt.findOne({
    status: "paid",
    mpesaCode: { $exists: false },
    payment: { $exists: true },
    amount,
    accountRef: new RegExp(`^${escapeRegex(account.replace(/\s+/g, ""))}$`, "i"),
    createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  }).sort({ createdAt: 1 });
  if (promptWaiting) {
    promptWaiting.mpesaCode = transId;
    await promptWaiting.save();
    await fillInMpesaCode(promptWaiting.payment!, transId);
    tx.set({ status: "matched", student: promptWaiting.student, payment: promptWaiting.payment, note: "Already recorded from a prompt." });
    await tx.save();
    return tx;
  }

  const student = amount >= 1 ? await findStudentByAccount(account) : null;
  if (!student) return tx; // stays unmatched for the bursar

  try {
    const payment = await recordPayment({
      studentId: student._id,
      amount,
      method: "mpesa",
      reference: transId,
      date: tx.date,
      note: `Paybill, account ${account}${payerName ? `, paid by ${payerName}` : ""}${simulated ? " (test mode)" : ""}`,
      recordedByName: "M-Pesa (automatic)",
    });
    tx.set({ status: "matched", student: student._id, payment: payment._id });
    await tx.save();
    await sendReceipt(student._id, payment);
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    // Recorded a moment ago from a prompt's result: link to it.
    const recorded = await Payment.findOne({ method: "mpesa", reference: transId, isVoid: false });
    if (recorded) {
      tx.set({ status: "matched", student: recorded.student, payment: recorded._id, note: "Already recorded from a prompt." });
      await tx.save();
    }
  }
  return tx;
}
