// Fee reminders: email the parents of every current student who owes at least a chosen amount.
// Preview first (who, how much, which parents can't be reached), then send. The server allows one
// sending every 7 days, so parents aren't emailed about the same balance again and again.
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { ReminderPreview } from "../../api/types";
import { formatWhen, ksh } from "./feeOptions";

const FeeReminders = () => {
  const [minBalance, setMinBalance] = useState("1");
  const [preview, setPreview] = useState<ReminderPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0); // bump to load the preview again

  useEffect(() => {
    api<ReminderPreview>(`/fees/reminders/preview?minBalance=${encodeURIComponent(minBalance || "1")}`)
      .then((data) => {
        setPreview(data);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the preview."));
    // Only on first load and after Preview/Send: not on every key press in the amount box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const showPreview = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setVersion((v) => v + 1);
  };

  const send = async () => {
    if (!preview) return;
    const students = preview.rows.filter((row) => row.parents > 0).length;
    if (!window.confirm(`Email fee reminders to ${preview.emails} parents of ${students} students? You can send reminders again only after 7 days.`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string }>("/fees/reminders", { method: "POST", body: { minBalance: Number(minBalance) } });
      setMessage(data.message);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reminders.");
    } finally {
      setBusy(false);
    }
  };

  const unreachable = preview?.rows.filter((row) => row.parents === 0) ?? [];
  const total = preview?.rows.reduce((sum, row) => sum + row.balance, 0) ?? 0;

  return (
    <div>
      <p><Link to="/portal/fees">← Fee balances</Link></p>
      <h2>Fee Reminders</h2>
      <p className="portal-muted">
        Emails the parents of every current student who owes at least the amount below, with her balance and how to pay.
        Reminders can be sent once every 7 days.
      </p>

      {preview?.last && (
        <p className="portal-muted">
          Last sent {formatWhen(preview.last.at)}
          {preview.last.by && ` by ${preview.last.by}`}: {preview.last.emails} emails, balances of {ksh(preview.last.minBalance)} or more.
          {preview.canSendAt && <strong> Reminders can be sent again from {formatWhen(preview.canSendAt)}.</strong>}
        </p>
      )}

      <form className="portal-toolbar" onSubmit={showPreview}>
        <label className="fee-date-label">
          Students owing at least Ksh
          <input className="fee-year-input" type="number" min={1} step={1} value={minBalance} onChange={(e) => setMinBalance(e.target.value)} required />
        </label>
        <button type="submit" className="portal-button portal-button--light">Preview</button>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {preview && (
        <>
          <div className="portal-card">
            <p>
              <strong>{preview.rows.length}</strong> student{preview.rows.length === 1 ? " owes" : "s owe"}{" "}
              {ksh(preview.minBalance)} or more, <strong>{ksh(total)}</strong> in all.{" "}
              {preview.emails} parent email{preview.emails === 1 ? "" : "s"} will be sent.
            </p>
            {unreachable.length > 0 && (
              <p className="portal-error">
                {unreachable.length} student{unreachable.length === 1 ? " has" : "s have"} no parent who can be emailed
                (no email address, or the parent's login is switched off). Marked below: call them instead.
              </p>
            )}
            <div className="portal-form__actions">
              <button type="button" className="portal-button" disabled={busy || preview.emails === 0 || Boolean(preview.canSendAt)} onClick={send}>
                {busy ? "Sending…" : `Send to ${preview.emails} parent${preview.emails === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>

          {preview.rows.length > 0 && (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th className="money">Balance</th>
                    <th>Parents emailed</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.studentId}>
                      <td>
                        <Link to={`/portal/fees/students/${row.studentId}`}>{row.name}</Link>{" "}
                        <small className="portal-muted">{row.admissionNo}</small>
                      </td>
                      <td>{row.className}</td>
                      <td className="money">{ksh(row.balance)}</td>
                      <td>{row.parents > 0 ? row.parents : <span className="portal-status portal-status--failed">None can be emailed</span>}</td>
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

export default FeeReminders;
