import { Schema, model } from "mongoose";

// An STK Push prompt: the PIN request sent to a phone from the portal, by a parent (or the
// student) on My Fees or by the bursar on a student's fee page. When M-Pesa reports it paid,
// a Payment is recorded and linked here.
export const PROMPT_STATUSES = ["pending", "paid", "failed", "cancelled"] as const;

const mpesaPromptSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    phone: { type: String, required: true }, // "2547XXXXXXXX"
    amount: { type: Number, required: true, min: 1 },
    accountRef: { type: String, required: true }, // her admission number, shown on the parent's M-Pesa message
    checkoutRequestId: { type: String, required: true, unique: true }, // Safaricom's id for the prompt
    merchantRequestId: { type: String },
    simulated: { type: Boolean, default: false },

    status: { type: String, enum: PROMPT_STATUSES, default: "pending" },
    resultCode: { type: Number },
    resultDesc: { type: String },
    mpesaCode: { type: String }, // e.g. "QGH7XK2LMN", from Safaricom's result message
    payment: { type: Schema.Types.ObjectId, ref: "Payment" },
    lastCheckedAt: { type: Date }, // when we last asked Safaricom about it (at most every 15 seconds)

    requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
    requestedByName: { type: String },
  },
  { timestamps: true },
);

mpesaPromptSchema.index({ createdAt: -1 });
mpesaPromptSchema.index({ phone: 1, createdAt: -1 });

export const MpesaPrompt = model("MpesaPrompt", mpesaPromptSchema);

// A payment made straight to the paybill (C2B), as Safaricom reports it. Saved before anything
// else, so none is lost. "matched": recorded as a Payment for a student. "unmatched": the account
// number didn't match an admission number, so it waits for the bursar to choose the student.
// "set-aside": the bursar decided it isn't a fee payment (with a reason).
export const PAYBILL_STATUSES = ["matched", "unmatched", "set-aside"] as const;

const mpesaTransactionSchema = new Schema(
  {
    transId: { type: String, required: true, unique: true }, // the M-Pesa code
    amount: { type: Number, required: true },
    account: { type: String, trim: true }, // what the parent typed as the account number
    payerName: { type: String, trim: true },
    phone: { type: String }, // Safaricom may send this masked
    date: { type: String, required: true }, // "YYYY-MM-DD", Kenyan time
    transTime: { type: String }, // as sent, "YYYYMMDDHHmmss"
    shortCode: { type: String },
    simulated: { type: Boolean, default: false },

    status: { type: String, enum: PAYBILL_STATUSES, required: true },
    student: { type: Schema.Types.ObjectId, ref: "Student" },
    payment: { type: Schema.Types.ObjectId, ref: "Payment" },
    resolvedByName: { type: String }, // who assigned or set it aside
    resolvedAt: { type: Date },
    note: { type: String, trim: true },
  },
  { timestamps: true },
);

mpesaTransactionSchema.index({ status: 1, createdAt: -1 });

export const MpesaTransaction = model("MpesaTransaction", mpesaTransactionSchema);
