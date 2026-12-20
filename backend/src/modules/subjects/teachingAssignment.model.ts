import { Schema, model } from "mongoose";

// Who teaches a subject in a class, e.g. Ms Otieno teaches Biology in Grade 10 Rose (2027).
// Only this teacher (and admins) may enter that class's marks for the subject.
const teachingAssignmentSchema = new Schema(
  {
    schoolClass: { type: Schema.Types.ObjectId, ref: "SchoolClass", required: true },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    teacher: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

// One teacher per subject per class.
teachingAssignmentSchema.index({ schoolClass: 1, subject: 1 }, { unique: true });

export const TeachingAssignment = model("TeachingAssignment", teachingAssignmentSchema);
