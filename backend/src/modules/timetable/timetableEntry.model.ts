import { Schema, model } from "mongoose";

// Teaching days: Monday (1) to Friday (5).
export const DAYS = [1, 2, 3, 4, 5] as const;
export const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

// One lesson on a class's timetable, e.g. Grade 10 Rose has Biology on Monday, Lesson 3.
// The teacher isn't stored here: it comes from Subject Teachers (class + subject → teacher),
// so changing a subject's teacher updates the timetable too.
const timetableEntrySchema = new Schema(
  {
    schoolClass: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true },
    day: { type: Number, min: 1, max: 5, required: true }, // one of DAYS
    period: { type: Schema.Types.ObjectId, required: true }, // a period _id from the bell schedule
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
  },
  { timestamps: true },
);

// One lesson per class per slot.
timetableEntrySchema.index({ schoolClass: 1, day: 1, period: 1 }, { unique: true });

export const TimetableEntry = model("TimetableEntry", timetableEntrySchema);
