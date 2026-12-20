// Choices used on the student and class pages. Keep in step with the backend models.
import type { StudentStatus } from "../../api/types";

export const grades = [10, 11, 12];

// The three CBC senior school pathways.
export const pathways = ["STEM", "Social Sciences", "Arts and Sports Science"];

export const statusNames: Record<StudentStatus, string> = {
  active: "Active",
  transferred: "Transferred",
  graduated: "Graduated",
  left: "Left",
};

// Kenyan school year = calendar year.
export const currentYear = new Date().getFullYear();

// "Jane Wanjiru Kamau"
export function fullName(person: { firstName: string; middleName?: string; lastName: string }) {
  return [person.firstName, person.middleName, person.lastName].filter(Boolean).join(" ");
}
