import { Schema, model, type Types } from "mongoose";

export const PROMOTION_ACTIONS = ["promoted", "repeated", "graduated"] as const;

// What happened to one student in a promotion, with her values before and after,
// so the run can be shown in the log and undone exactly.
const entrySchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    admissionNo: { type: String }, // kept so the log still reads well if the record is deleted
    name: { type: String },
    action: { type: String, enum: PROMOTION_ACTIONS, required: true },
    fromGrade: { type: Number, required: true },
    fromClass: { type: Schema.Types.ObjectId, ref: "SchoolClass" },
    fromClassName: { type: String },
    fromStatus: { type: String, required: true },
    toGrade: { type: Number, required: true },
    toClass: { type: Schema.Types.ObjectId, ref: "SchoolClass" },
    toClassName: { type: String },
    toStatus: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: "User" }, // her login, if she has one
    loginDeactivated: { type: Boolean, default: false }, // graduates' logins are switched off
  },
  { _id: false },
);

// One year-end promotion: every student in one year's classes moved on to the next year.
const promotionRunSchema = new Schema(
  {
    fromYear: { type: Number, required: true },
    toYear: { type: Number, required: true },
    runBy: { type: Schema.Types.ObjectId, ref: "User" },
    entries: { type: [entrySchema], default: [] },
    createdClasses: { type: [{ type: Schema.Types.ObjectId, ref: "SchoolClass" }], default: [] },
    undoneAt: { type: Date },
    undoneBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export const PromotionRun = model("PromotionRun", promotionRunSchema);

// Simple hand-written shape of a run read with .lean().
export type PromotionEntry = {
  student: Types.ObjectId;
  admissionNo?: string;
  name?: string;
  action: (typeof PROMOTION_ACTIONS)[number];
  fromGrade: number;
  fromClass?: Types.ObjectId | null;
  fromClassName?: string;
  fromStatus: string;
  toGrade: number;
  toClass?: Types.ObjectId | null;
  toClassName?: string;
  toStatus: string;
  user?: Types.ObjectId | null;
  loginDeactivated: boolean;
};
