import { Schema, model, type Types } from "mongoose";
import { className } from "../classes/schoolClass.model.js";

// The three CBC senior school pathways.
export const PATHWAYS = ["STEM", "Social Sciences", "Arts and Sports Science"] as const;

export const STUDENT_STATUSES = ["active", "transferred", "graduated", "left"] as const;

// Day scholars and boarders pay different fees.
export const RESIDENCES = ["day", "boarding"] as const;

// The school record of a student. Her login account (if any) is a separate User,
// linked through `user`, so a record can exist before she is given a login.
const studentSchema = new Schema(
  {
    admissionNo: { type: String, required: true, trim: true, uppercase: true, unique: true },
    firstName: { type: String, required: true, trim: true },
    middleName: { type: String, trim: true },
    lastName: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date },

    grade: { type: Number, min: 10, max: 12, required: true }, // one of GRADES
    schoolClass: { type: Schema.Types.ObjectId, ref: "SchoolClass" },
    pathway: { type: String, enum: PATHWAYS },
    // Plain subject names for now; Phase 4 (results) adds a proper subject list.
    subjects: { type: [String], default: [] },

    status: { type: String, enum: STUDENT_STATUSES, default: "active" },
    admissionYear: { type: Number },
    residence: { type: String, enum: RESIDENCES, default: "day" },
    // Share of the fees covered by a bursary, taken off each new invoice. Set on the Fees pages only,
    // and not sent with the student record, because teachers can see that record.
    bursaryPercent: { type: Number, min: 0, max: 100, default: 0 },

    user: { type: Schema.Types.ObjectId, ref: "User" }, // her login account
    parents: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] }, // parent accounts
    // Passport photo (a ProfilePhoto), set by her, her parents or an admin. Her login uses the same photo.
    photo: { type: Schema.Types.ObjectId, ref: "ProfilePhoto" },
  },
  { timestamps: true },
);

export const Student = model("Student", studentSchema);

// What a student record looks like after .populate(...).lean().
// Kept as a simple hand-written type instead of Mongoose's heavy inferred types.
type PersonRef = { _id: Types.ObjectId; firstName: string; lastName: string; email?: string; phone?: string };

export type PopulatedStudent = {
  _id: Types.ObjectId;
  admissionNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth?: Date;
  grade: number;
  schoolClass?: { _id: Types.ObjectId; grade: number; stream: string; year: number } | null;
  pathway?: string;
  subjects: string[];
  status: string;
  admissionYear?: number;
  residence?: string;
  user?: { _id: Types.ObjectId; email?: string; admissionNo?: string; isActive: boolean } | null;
  parents: PersonRef[];
  photo?: Types.ObjectId | null;
  createdAt: Date;
};

// Fill in the linked class, login account and parents. Use with .lean().
export const studentPopulate = [
  { path: "schoolClass", select: "grade stream year" },
  { path: "user", select: "email admissionNo isActive" },
  { path: "parents", select: "firstName lastName email phone" },
];

// The student data sent to the browser.
export function studentView(s: PopulatedStudent) {
  return {
    id: String(s._id),
    admissionNo: s.admissionNo,
    firstName: s.firstName,
    middleName: s.middleName,
    lastName: s.lastName,
    dateOfBirth: s.dateOfBirth,
    grade: s.grade,
    classId: s.schoolClass ? String(s.schoolClass._id) : undefined,
    className: s.schoolClass ? `${className(s.schoolClass)} (${s.schoolClass.year})` : undefined,
    pathway: s.pathway,
    subjects: s.subjects ?? [],
    status: s.status,
    admissionYear: s.admissionYear,
    residence: s.residence ?? "day", // records from before Phase 8 have none
    photo: s.photo ? String(s.photo) : undefined,
    login: s.user
      ? { id: String(s.user._id), login: s.user.admissionNo || s.user.email, isActive: s.user.isActive }
      : undefined,
    parents: (s.parents ?? []).map((p) => ({
      id: String(p._id),
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      phone: p.phone,
    })),
    createdAt: s.createdAt,
  };
}
