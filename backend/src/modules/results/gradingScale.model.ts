import { Schema, model } from "mongoose";

// The school's grading scale: percentage bands, each with a CBC level and points.
// There is only ever one scale document; admins edit it on the Grading Scale page.
const gradingScaleSchema = new Schema(
  {
    bands: [
      {
        _id: false,
        code: { type: String, required: true, trim: true }, // e.g. "EE1"
        label: { type: String, trim: true }, // e.g. "Exceeding Expectations"
        min: { type: Number, required: true }, // lowest percentage in this band
        points: { type: Number, required: true },
      },
    ],
  },
  { timestamps: true },
);

export const GradingScale = model("GradingScale", gradingScaleSchema);

export type Band = { code: string; label?: string | null; min: number; points: number };

// Used until an admin saves the school's own scale: the 8-level KNEC CBC scale.
export const DEFAULT_BANDS: Band[] = [
  { code: "EE1", label: "Exceeding Expectations", min: 90, points: 8 },
  { code: "EE2", label: "Exceeding Expectations", min: 75, points: 7 },
  { code: "ME1", label: "Meeting Expectations", min: 58, points: 6 },
  { code: "ME2", label: "Meeting Expectations", min: 41, points: 5 },
  { code: "AE1", label: "Approaching Expectations", min: 31, points: 4 },
  { code: "AE2", label: "Approaching Expectations", min: 21, points: 3 },
  { code: "BE1", label: "Below Expectations", min: 11, points: 2 },
  { code: "BE2", label: "Below Expectations", min: 0, points: 1 },
];

// The current scale, highest band first.
export async function getBands(): Promise<Band[]> {
  const scale = await GradingScale.findOne();
  const bands = scale && scale.bands.length > 0 ? scale.bands.map((b) => ({ code: b.code, label: b.label, min: b.min, points: b.points })) : DEFAULT_BANDS;
  return [...bands].sort((a, b) => b.min - a.min);
}

// The band a percentage falls in. Rounded first, so 89.6% counts as 90%.
export function bandFor(percent: number, bands: Band[]) {
  const rounded = Math.round(percent);
  return bands.find((b) => rounded >= b.min) ?? bands[bands.length - 1];
}
