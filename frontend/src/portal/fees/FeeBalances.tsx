// Fee balances: every student's total billed, paid and balance, filtered by class or name.
// Opens each student's fee page to record payments.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import type { FeeBalanceRow, SchoolClass } from "../../api/types";
import { statusNames } from "../students/studentOptions";
import { balanceText, ksh, residenceNames } from "./feeOptions";

type Summary = { students: number; invoiced: number; paid: number; owing: number; credit: number };

const FeeBalances = () => {
  // A search can come in the address, e.g. /portal/fees?search=jane
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [filters, setFilters] = useState({ classId: "", status: "active", owing: false, search: initialSearch });
  const [searchText, setSearchText] = useState(initialSearch);
  const [rows, setRows] = useState<FeeBalanceRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ status: filters.status });
    if (filters.classId) params.set("classId", filters.classId);
    if (filters.owing) params.set("owing", "true");
    if (filters.search) params.set("search", filters.search);
    api<{ rows: FeeBalanceRow[]; summary: Summary }>(`/fees/balances?${params}`)
      .then((data) => {
        setRows(data.rows);
        setSummary(data.summary);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load balances."))
      .finally(() => setLoading(false));
  }, [filters]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setFilters({ ...filters, search: searchText.trim() });
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Fee Balances</h2>
        <div className="portal-heading__side">
          <Link to="/portal/fees/payments" className="portal-button portal-button--light">Payments received</Link>
          <Link to="/portal/fees/reminders" className="portal-button portal-button--light">Send reminders</Link>
          <Link to="/portal/fees/billing" className="portal-button">Bill students</Link>
        </div>
      </div>

      <form className="portal-toolbar" onSubmit={search}>
        <input
          type="search"
          placeholder="Name or admission number"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <button className="portal-button portal-button--light" type="submit">Search</button>
        <select value={filters.classId} onChange={(e) => setFilters({ ...filters, classId: e.target.value })} aria-label="Class">
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
          <option value="none">Not placed in a class</option>
        </select>
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} aria-label="Status">
          <option value="active">Current students</option>
          <option value="all">All students, including those who left</option>
        </select>
        <label className="fee-check">
          <input type="checkbox" checked={filters.owing} onChange={(e) => setFilters({ ...filters, owing: e.target.checked })} />
          Only those who owe
        </label>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {summary && (
        <div className="fee-summary">
          <div className="dash-tile dash-tile--lavender">
            <span className="dash-tile__label">Billed</span>
            <strong className="dash-tile__value">{ksh(summary.invoiced)}</strong>
            <span className="dash-tile__note">{summary.students} students</span>
          </div>
          <div className="dash-tile dash-tile--blue">
            <span className="dash-tile__label">Paid</span>
            <strong className="dash-tile__value">{ksh(summary.paid)}</strong>
          </div>
          <div className="dash-tile dash-tile--pink">
            <span className="dash-tile__label">Owed</span>
            <strong className="dash-tile__value">{ksh(summary.owing)}</strong>
            {summary.credit > 0 && <span className="dash-tile__note">{ksh(summary.credit)} paid in advance</span>}
          </div>
        </div>
      )}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="portal-muted">No students match.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Class</th>
                <th>Day / boarding</th>
                <th className="money">Billed</th>
                <th className="money">Paid</th>
                <th className="money">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.studentId}>
                  <td>
                    <Link to={`/portal/fees/students/${row.studentId}`}>{row.name}</Link>
                    <small className="portal-muted"> {row.admissionNo}</small>
                    {row.status !== "active" && <span className="portal-badge portal-badge--grey">{statusNames[row.status]}</span>}
                  </td>
                  <td>{row.className ?? "Not placed"}</td>
                  <td>
                    {residenceNames[row.residence]}
                    {row.bursaryPercent > 0 && <small className="portal-muted"> · {row.bursaryPercent}% bursary</small>}
                  </td>
                  <td className="money">{ksh(row.invoiced)}</td>
                  <td className="money">{ksh(row.paid)}</td>
                  <td className={`money${row.balance > 0 ? " fee-owing" : ""}`}>{balanceText(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default FeeBalances;
