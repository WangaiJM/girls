import { Schema, model } from "mongoose";
import { RESIDENCES } from "../students/student.model.js";
import { feeItemSchema, sumItems, type FeeItem } from "./feeStructure.model.js";

// What one student is billed for one term. The items are copied from the fee structure
// when the invoice is made, so later changes to the structure don't change old invoices.
// The bursar can still edit an invoice's items (e.g. add a trip, or remove boarding).
const invoiceSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    year: { type: Number, required: true },
    term: { type: Number, required: true, min: 1, max: 3 },
    grade: { type: Number, required: true },
    residence: { type: String, enum: RESIDENCES, required: true },
    items: { type: [feeItemSchema], default: [] },
    bursaryPercent: { type: Number, min: 0, max: 100, default: 0 },
    bursaryAmount: { type: Number, default: 0 }, // taken off the items' sum
    total: { type: Number, required: true }, // what she owes for the term
    note: { type: String, trim: true },
    // When the invoice was last emailed to her parents (on billing, or by the bursar's
    // "Email invoice" button, which then waits an hour before it can send it again).
    emailedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

// One invoice per student per term.
invoiceSchema.index({ student: 1, year: 1, term: 1 }, { unique: true });

export const Invoice = model("Invoice", invoiceSchema);

// The bursary is rounded to whole shillings, so the total is always whole shillings too.
export function invoiceTotals(items: FeeItem[], bursaryPercent: number) {
  const gross = sumItems(items);
  const bursaryAmount = Math.round((gross * bursaryPercent) / 100);
  return { bursaryAmount, total: gross - bursaryAmount };
}
