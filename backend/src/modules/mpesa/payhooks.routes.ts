// Addresses Safaricom posts to: prompt results and paybill payments. There is no login here;
// the secret in the path (MPESA_CALLBACK_SECRET) is what keeps others from posting fake payments,
// so it must never be shown or committed. Only open in "sandbox" and "production" mode.
import { timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { env, mpesaMode } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { receivePaybillPayment, settlePrompt } from "./mpesa.js";

const router = Router();

// The reply Safaricom expects: anything else makes it treat the message as not delivered.
const accepted = { ResultCode: 0, ResultDesc: "Accepted" };

function checkSecret(req: Request, _res: Response, next: NextFunction) {
  const live = mpesaMode === "sandbox" || mpesaMode === "production";
  const given = Buffer.from(String(req.params.secret ?? ""));
  const expected = Buffer.from(env.MPESA_CALLBACK_SECRET);
  if (!live || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new ApiError(404, "Not found");
  }
  next();
}

// Result of a prompt (STK Push).
router.post("/:secret/stk", checkSecret, async (req, res) => {
  const callback = req.body?.Body?.stkCallback;
  if (callback?.CheckoutRequestID) {
    const items: { Name: string; Value?: unknown }[] = callback.CallbackMetadata?.Item ?? [];
    const value = (name: string) => items.find((item) => item.Name === name)?.Value;
    const code = value("MpesaReceiptNumber");
    await settlePrompt(String(callback.CheckoutRequestID), {
      resultCode: Number(callback.ResultCode),
      resultDesc: String(callback.ResultDesc ?? ""),
      mpesaCode: code ? String(code) : undefined,
      transactionDate: value("TransactionDate"),
    });
  }
  res.json(accepted);
});

// Asked before a paybill payment goes through. Every payment is accepted: one with an unknown
// account number is kept for the bursar rather than sent back to the parent.
router.post("/:secret/c2b/validate", checkSecret, (_req, res) => {
  res.json(accepted);
});

// A paybill payment that went through.
router.post("/:secret/c2b/confirm", checkSecret, async (req, res) => {
  await receivePaybillPayment(req.body ?? {});
  res.json(accepted);
});

export default router;
