// Shared by the timetable pages.
import type { Period, TimetableEntry } from "../../api/types";

// Teaching days, Monday (1) to Friday (5). Keep in step with the backend.
export const days = [
  { value: 1, name: "Monday" },
  { value: 2, name: "Tuesday" },
  { value: 3, name: "Wednesday" },
  { value: 4, name: "Thursday" },
  { value: 5, name: "Friday" },
];

// The lessons in one slot (a teacher may have more than one if two classes clash).
export function lessonsAt(entries: TimetableEntry[], day: number, period: Period) {
  return entries.filter((e) => e.day === day && e.periodId === period.id);
}
