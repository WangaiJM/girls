// Shared helpers and labels for the fees pages.
import type { PaymentMethod, Residence } from "../../api/types";
import type { User } from "../../auth/authContext";

// Staff positions that may manage fees, besides admins. Keep in step with the backend's
// FINANCE_POSITIONS (middleware/auth.ts).
const financePositions = ["bursar", "principal"];

export function canManageFees(user: User | null) {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.role === "staff" && financePositions.includes((user.position ?? "").trim().toLowerCase());
}

export const terms = [1, 2, 3];

// Where parents pay fees today: the school's bank account through the bank's own paybill.
// A placeholder until the M-Pesa integration is switched on: these payments are not recorded
// automatically, the bursar records each one by hand.
export const schoolBank = {
  bank: "Cooperative Bank of Kenya, Naivasha Branch",
  paybill: "400200",
  accountName: "PETAL GIRLS HIGH SCHOOL",
  accountNumber: "01192835350900",
};

export const residenceNames: Record<Residence, string> = { day: "Day", boarding: "Boarding" };

export const methodNames: Record<PaymentMethod, string> = {
  cash: "Cash",
  bank: "Bank deposit",
  mpesa: "M-Pesa",
  cheque: "Cheque",
  other: "Other",
};

// "Ksh 12,500"
export function ksh(amount: number) {
  return `Ksh ${amount.toLocaleString("en-KE")}`;
}

// What a balance means in words: owed, in credit, or paid up.
export function balanceText(balance: number) {
  if (balance > 0) return `${ksh(balance)} due`;
  if (balance < 0) return `${ksh(-balance)} credit`;
  return "Paid up";
}

// Today's date in Kenya as "YYYY-MM-DD" (for date inputs).
export function todayInKenya() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
}

// "21 Dec 2026" from "2026-12-21"
export function formatDay(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "24 Dec, 14:05" in Kenyan time, for when an invoice was emailed.
export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// "15:05" in Kenyan time.
export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
}
