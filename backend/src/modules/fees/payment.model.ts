import { Schema, model } from "mongoose";

// "mpesa" covers M-Pesa payments recorded by hand (from the code on the parent's message) and
// those recorded automatically from Safaricom (prompts sent from the portal, and paybill payments).
export const PAYMENT_METHODS = ["cash", "bank", "mpesa", "cheque", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// Money received for a student. Payments aren't tied to an invoice: her balance is
// everything invoiced minus everything paid, so overpayments carry forward on their own.
// A mistaken payment is voided, not deleted, so the receipt number and who did it stay on record.
const paymentSchema = new Schema(
  {
    receiptNo: { type: String, required: true, unique: true }, // e.g. "RCT-00042"
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    reference: { type: String, trim: true, uppercase: true }, // M-Pesa code, bank slip or cheque number
    date: { type: String, required: true }, // "YYYY-MM-DD", the day the money was paid
    note: { type: String, trim: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User" },
    recordedByName: { type: String }, // kept even if that account is deleted later

    isVoid: { type: Boolean, default: false },
    voidedAt: { type: Date },
    voidedByName: { type: String },
    voidReason: { type: String, trim: true },
  },
  { timestamps: true },
);

paymentSchema.index({ student: 1, date: 1 });
paymentSchema.index({ date: 1 });
// An M-Pesa code is used once only, so the same payment can't be counted twice.
paymentSchema.index(
  { reference: 1 },
  { unique: true, partialFilterExpression: { method: "mpesa", isVoid: false } },
);

export const Payment = model("Payment", paymentSchema);

// Receipt numbers come from a counter, so they never repeat, even after a void.
const counterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } });
const Counter = model("Counter", counterSchema);

export async function nextReceiptNo() {
  const counter = await Counter.findOneAndUpdate(
    { _id: "receipt" },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return `RCT-${String(counter.seq).padStart(5, "0")}`;
}
