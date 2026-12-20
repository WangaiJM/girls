// Attendance choices, in the order they are shown. Keep in step with the backend model.
import type { AttendanceStatus } from "../../api/types";

export const statusOrder: AttendanceStatus[] = ["present", "absent", "late", "excused"];

export const statusLabels: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
};

// "Mon, 21 Dec 2026"
export function formatDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

// 1 January of this year, as the default start of a report.
export function startOfYear() {
  return `${new Date().getFullYear()}-01-01`;
}

// Today as "YYYY-MM-DD" in local time.
export function todayString() {
  return new Date().toLocaleDateString("en-CA");
}
