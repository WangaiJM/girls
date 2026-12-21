import { Schema, model } from "mongoose";
import { RESIDENCES } from "../students/student.model.js";

export const TERMS = [1, 2, 3] as const;

// One line of a fee structure or invoice, e.g. { name: "Tuition", amount: 9800 }. Amounts are whole shillings.
export const feeItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// What a student pays for one term: one structure per year + term + grade + day/boarding.
const feeStructureSchema = new Schema(
  {
    year: { type: Number, required: true },
    term: { type: Number, required: true, min: 1, max: 3 }, // one of TERMS
    grade: { type: Number, required: true, min: 10, max: 12 },
    residence: { type: String, enum: RESIDENCES, required: true },
    items: { type: [feeItemSchema], default: [] },
  },
  { timestamps: true },
);

feeStructureSchema.index({ year: 1, term: 1, grade: 1, residence: 1 }, { unique: true });

export const FeeStructure = model("FeeStructure", feeStructureSchema);

export type FeeItem = { name: string; amount: number };

export function sumItems(items: FeeItem[]) {
  return items.reduce((sum, item) => sum + item.amount, 0);
}
