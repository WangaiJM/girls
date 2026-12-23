// Bill students for a term: preview who will be billed and how much, then create the invoices.
// Students already billed for the term are skipped, so this can be run again after new
// students join or a missing fee structure is added.
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { BillingResult } from "../../api/types";
import { ksh, residenceNames, terms } from "./feeOptions";

const actionLabels = { create: "Will be billed", skip: "Already billed", missing: "No fees set" };
const actionClass = {
  create: "portal-status portal-status--live",
  skip: "portal-status",
  missing: "portal-status portal-status--failed",
};

const BillStudents = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [term, setTerm] = useState(1);
  const [result, setResult] = useState<BillingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const run = async (dryRun: boolean) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await api<BillingResult>("/fees/invoices/generate", { method: "POST", body: { year, term, dryRun } });
      if (dryRun) {
        setResult(data);
      } else {
        setResult(null);
        setMessage(
          `${data.summary.create} student${data.summary.create === 1 ? "" : "s"} billed a total of ${ksh(data.summary.totalAmount)} for Term ${term} ${year}. ` +
            `${data.summary.emailed} parent email${data.summary.emailed === 1 ? "" : "s"} with the invoice ${data.summary.emailed === 1 ? "is" : "are"} on the way (see the Email Log).`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  // A new choice of term or year needs a new preview.
  const choose = (nextYear: number, nextTerm: number) => {
    setYear(nextYear);
    setTerm(nextTerm);
    setResult(null);
  };

  const summary = result?.summary;

  return (
    <div>
      <p><Link to="/portal/fees">← Fee balances</Link></p>
      <h2>Bill Students</h2>
      <p className="portal-muted">
        Makes one invoice per student for the term, from the <Link to="/portal/fees/structures">fee structure</Link> for
        her grade and day/boarding, less her bursary. Only current students placed in a class for that year are billed.
        Students already billed for the term are skipped. Each new invoice is emailed to her parents.
      </p>

      <div className="portal-toolbar">
        <select value={year} onChange={(e) => choose(Number(e.target.value), term)} aria-label="Year">
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select value={term} onChange={(e) => choose(year, Number(e.target.value))} aria-label="Term">
          {terms.map((t) => (
            <option key={t} value={t}>Term {t}</option>
          ))}
        </select>
        <button type="button" className="portal-button portal-button--light" disabled={busy} onClick={() => run(true)}>
          {busy && !result ? "Checking…" : "Preview"}
        </button>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {result && summary && (
        <>
          <div className="portal-card">
            <p>
              <strong>{summary.create}</strong> student{summary.create === 1 ? "" : "s"} will be billed a total of{" "}
              <strong>{ksh(summary.totalAmount)}</strong> for Term {term} {year}.
              {summary.skip > 0 && ` ${summary.skip} already billed.`}
            </p>
            {summary.missing > 0 && (
              <p className="portal-error">
                {summary.missing} student{summary.missing === 1 ? " has" : "s have"} no fee structure for their grade and
                day/boarding. Add it on the Fee Structures page, then preview again.
              </p>
            )}
            {summary.unplaced > 0 && (
              <p className="portal-muted">
                {summary.unplaced} current student{summary.unplaced === 1 ? " is" : "s are"} not in a {year} class, so
                won't be billed. Place them on the Students page first.
              </p>
            )}
            <div className="portal-form__actions">
              <button
                type="button"
                className="portal-button"
                disabled={busy || summary.create === 0}
                onClick={() => {
                  if (window.confirm(`Bill ${summary.create} students ${ksh(summary.totalAmount)} in total?`)) run(false);
                }}
              >
                {busy ? "Billing…" : `Bill ${summary.create} student${summary.create === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>

          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Day / boarding</th>
                  <th className="money">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.studentId}>
                    <td>
                      {row.name} <small className="portal-muted">{row.admissionNo}</small>
                    </td>
                    <td>{row.className}</td>
                    <td>{residenceNames[row.residence]}</td>
                    <td className="money">{row.total !== undefined ? ksh(row.total) : ""}</td>
                    <td>
                      <span className={actionClass[row.action]}>{actionLabels[row.action]}</span>
                      {row.message && <small className="portal-muted"> {row.message}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default BillStudents;
