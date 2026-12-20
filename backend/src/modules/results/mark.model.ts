import { Schema, model } from "mongoose";

// One student's score in one subject for one assessment.
const markSchema = new Schema(
  {
    assessment: { type: Schema.Types.ObjectId, ref: "Assessment", required: true },
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    score: { type: Number, required: true }, // out of the assessment's outOf
    comment: { type: String, trim: true }, // optional teacher remark
    enteredBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

markSchema.index({ assessment: 1, student: 1, subject: 1 }, { unique: true });
markSchema.index({ student: 1 });

export const Mark = model("Mark", markSchema);
