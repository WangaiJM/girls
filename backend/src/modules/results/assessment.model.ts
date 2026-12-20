import { Schema, model } from "mongoose";

export const ASSESSMENT_TYPES = ["cat", "exam", "other"] as const;

// One sitting that marks are entered for, e.g. "Term 1 CAT 1" or "End of Term 2 Exam".
// A subject's term result is the weighted average of that term's assessments.
const assessmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ASSESSMENT_TYPES, default: "exam" },
    year: { type: Number, required: true },
    term: { type: Number, min: 1, max: 3, required: true },
    grades: { type: [Number], default: [10, 11, 12] }, // grades that sit it
    outOf: { type: Number, default: 100 }, // marks are entered out of this
    weight: { type: Number, default: 100 }, // share of the term result, e.g. 30 for a CAT, 70 for the exam
    // Students and parents see marks only after an admin releases the assessment.
    // Teachers can't change marks once released (admins still can, to fix mistakes).
    released: { type: Boolean, default: false },
    releasedAt: { type: Date },
  },
  { timestamps: true },
);

export const Assessment = model("Assessment", assessmentSchema);
