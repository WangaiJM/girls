// Edits a list of fee items (name + amount), e.g. Tuition 9,800 and Boarding 9,900.
// Amounts are kept as typed text while editing; use itemsFromRows() to turn them into numbers.
import { ksh } from "./feeOptions";
import type { ItemRow } from "./feeItems";

type Props = {
  rows: ItemRow[];
  onChange: (rows: ItemRow[]) => void;
};

const FeeItemsEditor = ({ rows, onChange }: Props) => {
  const update = (index: number, field: keyof ItemRow, value: string) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  return (
    <div className="fee-items">
      {rows.length === 0 && <p className="portal-muted">No items yet.</p>}
      {rows.map((row, index) => (
        <div key={index} className="fee-items__row">
          <input
            aria-label="Item"
            placeholder="Item, e.g. Tuition"
            value={row.name}
            onChange={(e) => update(index, "name", e.target.value)}
          />
          <input
            aria-label="Amount (Ksh)"
            placeholder="Ksh"
            type="number"
            min={0}
            step={1}
            value={row.amount}
            onChange={(e) => update(index, "amount", e.target.value)}
          />
          <button
            type="button"
            className="link-button"
            aria-label={`Remove ${row.name || "item"}`}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <div className="fee-items__footer">
        <button type="button" className="link-button" onClick={() => onChange([...rows, { name: "", amount: "" }])}>
          + Add item
        </button>
        <strong>Total: {ksh(total)}</strong>
      </div>
    </div>
  );
};

export default FeeItemsEditor;
