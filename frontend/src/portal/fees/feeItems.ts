// Helpers for FeeItemsEditor (kept out of the .tsx file, which may export only components).
import type { FeeItem } from "../../api/types";

// One item while it is being edited: the amount is the text in the box.
export type ItemRow = { name: string; amount: string };

export function rowsFromItems(items: FeeItem[]): ItemRow[] {
  return items.map((item) => ({ name: item.name, amount: String(item.amount) }));
}

// Rows left completely empty are dropped; an amount that isn't a whole number is an error.
export function itemsFromRows(rows: ItemRow[]): { items: FeeItem[]; error?: string } {
  const filled = rows.filter((row) => row.name.trim() || row.amount.trim());
  for (const row of filled) {
    if (!row.name.trim()) return { items: [], error: "Every item needs a name." };
    const amount = Number(row.amount);
    if (row.amount.trim() === "" || !Number.isInteger(amount) || amount < 0) {
      return { items: [], error: `Enter the amount for "${row.name.trim()}" in whole shillings.` };
    }
  }
  return { items: filled.map((row) => ({ name: row.name.trim(), amount: Number(row.amount) })) };
}
