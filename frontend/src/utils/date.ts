// Date helpers used across the site and portal.

// "20 Dec 2026"
export function formatDate(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}

// "20 Dec 2026, 14:30"
export function formatDateTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Turns a saved date into the "YYYY-MM-DD" text a date input needs.
export function toDateInput(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
