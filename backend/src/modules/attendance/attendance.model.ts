import { Schema, model } from "mongoose";

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;

// One student's attendance on one school day, from her class's daily register.
// The date is a plain "YYYY-MM-DD" string (Kenyan date), so there are no time zone surprises.
const attendanceSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    schoolClass: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true },
    date: { type: String, required: true },
    status: { type: String, enum: ATTENDANCE_STATUSES, required: true },
    note: { type: String, trim: true }, // e.g. "Sick, parent called"
    markedBy: { type: Schema.Types.ObjectId, ref: "User" },
    // Set once the parents are emailed about an absence, so re-saving the register doesn't email again.
    parentNotifiedAt: { type: Date },
  },
  { timestamps: true },
);

attendanceSchema.index({ student: 1, date: 1 }, { unique: true });
attendanceSchema.index({ schoolClass: 1, date: 1 });

export const Attendance = model("Attendance", attendanceSchema);

// Today's date in Kenya as "YYYY-MM-DD", whatever time zone the server runs in.
export function todayInKenya() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
}

// "Monday, 21 December 2026"
export function formatSchoolDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
