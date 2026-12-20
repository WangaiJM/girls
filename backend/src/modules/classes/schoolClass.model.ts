import { Schema, model } from "mongoose";

// Senior school (CBC) grades taught at Petal.
export const GRADES = [10, 11, 12] as const;

// A class is one stream of one grade in one academic year, e.g. "Grade 10 Rose" in 2027.
// Stream names are free text, so the school can use whatever names it picks.
const schoolClassSchema = new Schema(
  {
    grade: { type: Number, min: 10, max: 12, required: true }, // one of GRADES
    stream: { type: String, required: true, trim: true },
    year: { type: Number, required: true }, // academic year (Kenyan school year = calendar year)
    classTeacher: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

// No two classes with the same grade and stream in the same year.
schoolClassSchema.index({ year: 1, grade: 1, stream: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export const SchoolClass = model("SchoolClass", schoolClassSchema, "classes");

// The name shown on screen, e.g. "Grade 10 Rose".
export function className(schoolClass: { grade: number; stream: string }) {
  return `Grade ${schoolClass.grade} ${schoolClass.stream}`;
}
