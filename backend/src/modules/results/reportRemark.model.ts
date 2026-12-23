import { Schema, model } from "mongoose";

// One remark on a report card, with who wrote it and when.
const remarkSchema = new Schema(
  {
    text: { type: String, required: true, trim: true },
    by: { type: Schema.Types.ObjectId, ref: "User" },
    at: { type: Date },
  },
  { _id: false },
);

// The class teacher's and the principal's remarks on one student's report card for one term.
// Either may be missing. Students and parents see them with the term's released results.
const reportRemarkSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    year: { type: Number, required: true },
    term: { type: Number, min: 1, max: 3, required: true },
    classTeacher: { type: remarkSchema },
    principal: { type: remarkSchema },
  },
  { timestamps: true },
);

reportRemarkSchema.index({ student: 1, year: 1, term: 1 }, { unique: true });

export const ReportRemark = model("ReportRemark", reportRemarkSchema);

export const REMARK_KINDS = ["classTeacher", "principal"] as const;
export type RemarkKind = (typeof REMARK_KINDS)[number];

export const REMARK_MAX = 500;
