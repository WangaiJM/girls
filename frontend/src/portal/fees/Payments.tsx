// Payments received in a period (this month by default), with totals per payment method.
// Voided payments are listed but not counted.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Payment, PaymentMethod } from "../../api/types";
import { formatDay, ksh, methodNames, todayInKenya } from "./feeOptions";

type PaymentsResult = {
  from: string;
  to: string;
  payments: Payment[];
  summary: { count: number; total: number; byMethod: Partial<Record<PaymentMethod, number>> };
};

const Payments = () => {
  const today = todayInKenya();
  const [filters, setFilters] = useState({ from: `${today.slice(0, 7)}-01`, to: today, method: "" });
  const [result, setResult] = useState<PaymentsResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ from: filters.from, to: filters.to });
    if (filters.method) params.set("method", filters.method);
    api<PaymentsResult>(`/fees/payments?${params}`)
      .then((data) => {
        setResult(data);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load payments."));
  }, [filters]);

  return (
    <div>
      <p><Link to="/portal/fees">← Fee balances</Link></p>
      <h2>Payments Received</h2>

      <div className="portal-toolbar">
        <label className="fee-date-label">
          From <input type="date" value={filters.from} max={filters.to} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
        </label>
        <label className="fee-date-label">
          To <input type="date" value={filters.to} min={filters.from} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        </label>
        <select value={filters.method} onChange={(e) => setFilters({ ...filters, method: e.target.value })} aria-label="Paid by">
          <option value="">All payment methods</option>
          {Object.entries(methodNames).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {!result ? (
        !error && <p className="portal-muted">Loading…</p>
      ) : (
        <>
          <div className="portal-card">
            <p>
              <strong>{ksh(result.summary.total)}</strong> received in {result.summary.count} payment
              {result.summary.count === 1 ? "" : "s"}, {formatDay(result.from)} to {formatDay(result.to)}.
            </p>
            {Object.keys(result.summary.byMethod).length > 1 && (
              <p className="portal-muted">
                {Object.entries(result.summary.byMethod)
                  .map(([method, amount]) => `${methodNames[method as PaymentMethod]}: ${ksh(amount ?? 0)}`)
                  .join(" · ")}
              </p>
            )}
          </div>

          {result.payments.length === 0 ? (
            <p className="portal-muted">No payments in this period.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Receipt</th>
                    <th>Student</th>
                    <th>Paid by</th>
                    <th className="money">Amount</th>
                    <th>Recorded by</th>
                  </tr>
                </thead>
                <tbody>
                  {result.payments.map((p) => (
                    <tr key={p.id} className={p.isVoid ? "is-void" : undefined}>
                      <td>{formatDay(p.date)}</td>
                      <td>
                        <Link to={`/portal/fees/receipts/${p.id}`} title="Open the receipt to print it">{p.receiptNo}</Link>
                        {p.isVoid && <small className="fee-void-note">Voided: {p.voidReason}</small>}
                      </td>
                      <td>
                        {p.student ? (
                          <Link to={`/portal/fees/students/${p.student.id}`}>{p.student.name}</Link>
                        ) : (
                          "Deleted student"
                        )}
                        {p.student && <small className="portal-muted"> {p.student.admissionNo}</small>}
                      </td>
                      <td>
                        {methodNames[p.method]}
                        {p.reference && ` ${p.reference}`}
                      </td>
                      <td className="money">{ksh(p.amount)}</td>
                      <td>{p.recordedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Payments;
