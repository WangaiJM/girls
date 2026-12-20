// Admin: the last 200 emails the system sent (or tried to send).
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { EmailLogEntry } from "../../api/types";
import { formatDateTime } from "../../utils/date";

const categoryNames: Record<string, string> = {
  "contact-office": "Contact form → office",
  "contact-autoreply": "Contact form auto-reply",
  announcement: "Announcement",
};

const statusNames: Record<EmailLogEntry["status"], string> = {
  sent: "Sent",
  logged: "Not sent (development mode)",
  failed: "Failed",
};

const EmailLog = () => {
  const [emails, setEmails] = useState<EmailLogEntry[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEmails = async (statusFilter: string) => {
    try {
      const data = await api<{ emails: EmailLogEntry[] }>(`/email-log${statusFilter ? `?status=${statusFilter}` : ""}`);
      setEmails(data.emails);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the email log.");
    }
  };

  // Load the list once when the page opens.
  useEffect(() => {
    api<{ emails: EmailLogEntry[] }>("/email-log")
      .then((data) => setEmails(data.emails))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the email log."))
      .finally(() => setLoading(false));
  }, []);

  const changeStatus = (value: string) => {
    setStatus(value);
    loadEmails(value);
  };

  return (
    <div>
      <h2>Email Log</h2>
      <p className="portal-muted">The most recent emails sent by the system, newest first.</p>

      <div className="portal-toolbar">
        <select value={status} onChange={(e) => changeStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="logged">Not sent (development mode)</option>
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : emails.length === 0 ? (
        <p className="portal-muted">No emails yet.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>When</th>
                <th>To</th>
                <th>Subject</th>
                <th>Type</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {emails.map((email) => (
                <tr key={email._id}>
                  <td>{formatDateTime(email.createdAt)}</td>
                  <td>{email.to}</td>
                  <td>{email.subject}</td>
                  <td>{categoryNames[email.category] ?? email.category}</td>
                  <td>
                    <span className={`portal-status portal-status--${email.status}`}>{statusNames[email.status]}</span>
                    {email.error && <small className="portal-error"> {email.error}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default EmailLog;
