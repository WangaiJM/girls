// Shared bits for the results pages.
import type { AssessmentType, Band } from "../../api/types";

export const typeNames: Record<AssessmentType, string> = { cat: "CAT", exam: "Exam", other: "Other" };

// The band a percentage falls in (same rule as the backend: rounded first, so 89.6% counts as 90%).
// `bands` come from the server highest first.
export function bandFor(percent: number, bands: Band[]) {
  const rounded = Math.round(percent);
  return bands.find((b) => rounded >= b.min) ?? bands[bands.length - 1];
}
