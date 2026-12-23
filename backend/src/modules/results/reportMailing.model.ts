import { Schema, model } from "mongoose";

// One sending of "your daughter's report card is ready" emails, for one class or the whole
// school, for one term. Its id is the emails' `batch` in the email log, so its progress can
// be counted, and the page can warn when a class has been emailed for that term before.
const reportMailingSchema = new Schema(
  {
    year: { type: Number, required: true },
    term: { type: Number, min: 1, max: 3, required: true },
    classes: { type: [{ type: Schema.Types.ObjectId, ref: "SchoolClass" }], default: [] },
    label: { type: String, required: true }, // "Grade 10 Rose" or "Whole school"
    students: { type: Number, default: 0 }, // students whose parents were emailed
    emails: { type: Number, default: 0 },
    sentBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

reportMailingSchema.index({ year: 1, term: 1 });

export const ReportMailing = model("ReportMailing", reportMailingSchema);
