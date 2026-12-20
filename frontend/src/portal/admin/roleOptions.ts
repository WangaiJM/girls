import type { Role } from "../../auth/authContext";

// Roles an admin can pick from, with the names shown on screen.
export const roleOptions: { value: Role; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "student", label: "Student" },
  { value: "parent", label: "Parent" },
  { value: "admin", label: "Administrator" },
];
