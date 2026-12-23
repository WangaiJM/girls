// The bursar's M-Pesa page. "Paybill payments": what parents paid straight to the paybill.
// Those whose account number matched no admission number wait here until the bursar picks the
// student (or sets them aside). "Prompts": the PIN prompts sent from the portal and how they ended.
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { FeeBalanceRow, MpesaPrompt, MpesaStatus, PaybillPayment } from "../../api/types";
import { formatDay, ksh, schoolBank } from "./feeOptions";

type Tab = "paybill" | "prompts";

const modeNames = { off: "Switched off", simulate: "Test mode", sandbox: "Safaricom sandbox", production: "Live" };

const paybillStatusNames = { unmatched: "Unmatched", matched: "Recorded", "set-aside": "Set aside" };
const paybillStatusClass = {
  unmatched: "portal-status portal-status--failed",
  matched: "portal-status portal-status--live",
  "set-aside": "portal-status",
};

const promptStatusNames = { pending: "Waiting", paid: "Paid", failed: "Not paid", cancelled: "Cancelled" };
const promptStatusClass = {
  pending: "portal-status portal-status--scheduled",
  paid: "portal-status portal-status--live",
  failed: "portal-status portal-status--failed",
  cancelled: "portal-status",
};

const sentAt = (date: string) =>
  new Date(date).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

const MpesaPayments = () => {
  const [status, setStatus] = useState<MpesaStatus | null>(null);
  const [tab, setTab] = useState<Tab>("paybill");
  const [paybillFilter, setPaybillFilter] = useState("unmatched");
  const [promptFilter, setPromptFilter] = useState("");
  const [payments, setPayments] = useState<PaybillPayment[]>([]);
  const [unmatched, setUnmatched] = useState(0);
  const [prompts, setPrompts] = useState<MpesaPrompt[]>([]);
  const [version, setVersion] = useState(0); // bump to reload
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Assigning an unmatched payment: the search for her and the matches found.
  const [assigning, setAssigning] = useState<PaybillPayment | null>(null);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<FeeBalanceRow[] | null>(null);

  // Test mode: pretend a parent paid to the paybill.
  const [test, setTest] = useState({ account: "", amount: "", payerName: "" });

  useEffect(() => {
    api<MpesaStatus>("/mpesa/status").then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    api<{ transactions: PaybillPayment[]; unmatched: number }>(`/mpesa/paybill?status=${paybillFilter}`)
      .then((data) => {
        setPayments(data.transactions);
        setUnmatched(data.unmatched);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load paybill payments."));
  }, [paybillFilter, version]);

  useEffect(() => {
    api<{ prompts: MpesaPrompt[] }>(`/mpesa/prompts${promptFilter ? `?status=${promptFilter}` : ""}`)
      .then((data) => setPrompts(data.prompts))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load prompts."));
  }, [promptFilter, version]);

  // Runs an action, shows its message or error, then reloads the lists.
  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setMessage("");
    try {
      const result = (await action()) as { message?: string } | undefined;
      setMessage(result?.message ?? "");
      setVersion((v) => v + 1);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return false;
    }
  };

  const startAssigning = (payment: PaybillPayment) => {
    setAssigning(payment);
    setSearch(payment.account);
    setMatches(null);
  };

  const findStudents = async (event: FormEvent) => {
    event.preventDefault();
    if (!search.trim()) return;
    try {
      const data = await api<{ rows: FeeBalanceRow[] }>(`/fees/balances?status=all&search=${encodeURIComponent(search.trim())}`);
      setMatches(data.rows.slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search students.");
    }
  };

  const assignTo = async (row: FeeBalanceRow) => {
    if (!assigning) return;
    if (!window.confirm(`Record ${ksh(assigning.amount)} (${assigning.mpesaCode}) for ${row.name}, ${row.admissionNo}?`)) return;
    const ok = await run(() =>
      api(`/mpesa/paybill/${assigning.id}/assign`, { method: "POST", body: { studentId: row.studentId } }),
    );
    if (ok) setAssigning(null);
  };

  const setAside = (payment: PaybillPayment) => {
    const reason = window.prompt(`Set aside ${payment.mpesaCode} (${ksh(payment.amount)})? Say why, e.g. "Not school fees, refunded".`);
    if (!reason?.trim()) return;
    run(() => api(`/mpesa/paybill/${payment.id}/set-aside`, { method: "POST", body: { reason } }));
  };

  const simulate = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await run(() =>
      api("/mpesa/paybill/simulate", {
        method: "POST",
        body: { account: test.account, amount: Number(test.amount), payerName: test.payerName.trim() || undefined },
      }),
    );
    if (ok) setTest({ account: "", amount: "", payerName: "" });
  };

  const checkPrompt = (prompt: MpesaPrompt) => run(() => api(`/mpesa/prompts/${prompt.id}`));

  return (
    <div>
      <div className="portal-heading">
        <h2>M-Pesa</h2>
        {status && (
          <div className="portal-heading__side">
            <span className={status.mode === "production" ? "portal-status portal-status--live" : "portal-status portal-status--scheduled"}>
              {modeNames[status.mode]}
            </span>
          </div>
        )}
      </div>

      {status?.mode === "off" && (
        <p className="portal-muted">
          M-Pesa payments are switched off, so parents don't see the Pay with M-Pesa option. Payments recorded earlier are
          still listed below.
        </p>
      )}
      <p className="portal-muted">
        Parents pay fees to {schoolBank.bank} through M-Pesa paybill <strong>{schoolBank.paybill}</strong>, account
        number <strong>{schoolBank.accountNumber}</strong> (account name {schoolBank.accountName}). These payments are not
        recorded automatically yet: record each one on the student's fee page, with the M-Pesa code from the bank
        statement or the parent's SMS.
      </p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      <div className="dash-tabs dash-tabs--pills" role="tablist" aria-label="M-Pesa lists">
        <button type="button" role="tab" aria-selected={tab === "paybill"} className={tab === "paybill" ? "is-active" : ""} onClick={() => setTab("paybill")}>
          Paybill payments {unmatched > 0 && <small>{unmatched} unmatched</small>}
        </button>
        <button type="button" role="tab" aria-selected={tab === "prompts"} className={tab === "prompts" ? "is-active" : ""} onClick={() => setTab("prompts")}>
          Prompts sent
        </button>
      </div>

      {tab === "paybill" ? (
        <>
          {status?.mode === "simulate" && (
            <form className="portal-card portal-toolbar fee-inline-form" onSubmit={simulate}>
              <strong>Test a paybill payment</strong>
              <input
                aria-label="Account number"
                placeholder="Account (admission no.)"
                value={test.account}
                onChange={(e) => setTest({ ...test, account: e.target.value })}
                required
              />
              <input
                type="number"
                min={1}
                step={1}
                aria-label="Amount"
                placeholder="Amount"
                className="fee-year-input"
                value={test.amount}
                onChange={(e) => setTest({ ...test, amount: e.target.value })}
                required
              />
              <input
                aria-label="Payer's name"
                placeholder="Payer's name (optional)"
                value={test.payerName}
                onChange={(e) => setTest({ ...test, payerName: e.target.value })}
              />
              <button className="portal-button portal-button--light" type="submit">Pay (test)</button>
            </form>
          )}

          <div className="portal-toolbar">
            <select value={paybillFilter} onChange={(e) => setPaybillFilter(e.target.value)} aria-label="Show">
              <option value="unmatched">Unmatched</option>
              <option value="matched">Recorded</option>
              <option value="set-aside">Set aside</option>
              <option value="all">All</option>
            </select>
          </div>

          {assigning && (
            <section className="portal-card">
              <h3>
                Who is {assigning.mpesaCode} ({ksh(assigning.amount)}) for?
              </h3>
              <p className="portal-muted">
                The payer typed "{assigning.account || "nothing"}" as the account number
                {assigning.payerName ? ` and paid as ${assigning.payerName}` : ""}.
              </p>
              <form className="portal-toolbar" onSubmit={findStudents}>
                <input
                  aria-label="Find the student"
                  placeholder="Name or admission number"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button className="portal-button portal-button--light" type="submit">Find</button>
                <button className="portal-button portal-button--light" type="button" onClick={() => setAssigning(null)}>
                  Cancel
                </button>
              </form>
              {matches &&
                (matches.length === 0 ? (
                  <p className="portal-muted">No student found. Try part of her name.</p>
                ) : (
                  <ul className="mpesa-matches">
                    {matches.map((row) => (
                      <li key={row.studentId}>
                        <span>
                          {row.name} <small className="portal-muted">{row.admissionNo}{row.className ? `, ${row.className}` : ""}</small>
                        </span>
                        <button type="button" className="portal-button" onClick={() => assignTo(row)}>
                          Record for her
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
            </section>
          )}

          {payments.length === 0 ? (
            <p className="portal-muted">
              {paybillFilter === "unmatched" ? "No unmatched payments. Every paybill payment has been recorded." : "No payments to show."}
            </p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>M-Pesa code</th>
                    <th className="money">Amount</th>
                    <th>Account typed</th>
                    <th>Paid by</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDay(p.date)}</td>
                      <td>{p.mpesaCode}</td>
                      <td className="money">{ksh(p.amount)}</td>
                      <td>{p.account || <span className="portal-muted">(none)</span>}</td>
                      <td>{p.payerName}</td>
                      <td>
                        <span className={paybillStatusClass[p.status]}>{paybillStatusNames[p.status]}</span>
                        {p.student && (
                          <small>
                            {" "}
                            <Link to={`/portal/fees/students/${p.student.id}`}>{p.student.name}</Link>
                            {p.receiptNo ? `, ${p.receiptNo}` : ""}
                          </small>
                        )}
                        {p.note && <small className="portal-muted"> {p.note}</small>}
                      </td>
                      <td className="portal-table__actions">
                        {p.status !== "matched" && (
                          <button type="button" className="link-button" onClick={() => startAssigning(p)}>
                            Choose student
                          </button>
                        )}
                        {p.status === "unmatched" && (
                          <button type="button" className="link-button" onClick={() => setAside(p)}>
                            Set aside
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="portal-toolbar">
            <select value={promptFilter} onChange={(e) => setPromptFilter(e.target.value)} aria-label="Show">
              <option value="">All prompts</option>
              <option value="pending">Waiting</option>
              <option value="paid">Paid</option>
              <option value="failed">Not paid</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          {prompts.length === 0 ? (
            <p className="portal-muted">No prompts to show.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Sent</th>
                    <th>Student</th>
                    <th>Phone</th>
                    <th className="money">Amount</th>
                    <th>Status</th>
                    <th>Sent by</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {prompts.map((p) => (
                    <tr key={p.id}>
                      <td>{sentAt(p.createdAt)}</td>
                      <td>
                        {p.student && <Link to={`/portal/fees/students/${p.student.id}`}>{p.student.name}</Link>}
                      </td>
                      <td>{p.phone}</td>
                      <td className="money">{ksh(p.amount)}</td>
                      <td>
                        <span className={promptStatusClass[p.status]}>{promptStatusNames[p.status]}</span>
                        {p.status === "paid" && (
                          <small>
                            {" "}
                            {p.receiptNo}
                            {p.mpesaCode ? `, ${p.mpesaCode}` : ""}
                          </small>
                        )}
                        {(p.status === "failed" || p.status === "cancelled") && p.resultDesc && (
                          <small className="portal-muted"> {p.resultDesc}</small>
                        )}
                      </td>
                      <td>{p.requestedByName}</td>
                      <td className="portal-table__actions">
                        {p.status === "pending" && (
                          <button type="button" className="link-button" onClick={() => checkPrompt(p)}>
                            Check now
                          </button>
                        )}
                      </td>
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

export default MpesaPayments;
