// Admin: the emails the system sent or is about to send (the email log is also the outbox).
// Shows the queue (big mailings go out over a few hours, within the mailbox's hourly limit),
// failed and bounced emails, a preview of each email, and a "Send test email" button.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { BounceCheckInfo, EmailLogEntry, EmailQueueInfo, EmailStatus } from "../../api/types";
import { formatDateTime } from "../../utils/date";

const categoryNames: Record<string, string> = {
  "contact-office": "Contact form → office",
  "contact-autoreply": "Contact form auto-reply",
  announcement: "Announcement",
  attendance: "Absence",
  fees: "Fee receipt",
  test: "Test email",
};

const statusNames: Record<EmailStatus, string> = {
  queued: "Waiting",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  bounced: "Bounced",
  logged: "Not sent (development mode)",
};

type LogResponse = { emails: EmailLogEntry[]; queue: EmailQueueInfo; bounceCheck: BounceCheckInfo };

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

const EmailLog = () => {
  const [data, setData] = useState<LogResponse | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [opened, setOpened] = useState<EmailLogEntry | null>(null);

  const load = async (statusFilter: string) => {
    try {
      setData(await api<LogResponse>(`/email-log${statusFilter ? `?status=${statusFilter}` : ""}`));
      setError("");
    } catch (err) {
      setError(errorText(err, "Could not load the email log."));
    }
  };

  // Load the list once when the page opens.
  useEffect(() => {
    api<LogResponse>("/email-log")
      .then(setData)
      .catch((err) => setError(errorText(err, "Could not load the email log.")));
  }, []);

  const changeStatus = (value: string) => {
    setStatus(value);
    load(value);
  };

  const sendTest = async () => {
    setTesting(true);
    setMessage("");
    setError("");
    try {
      const result = await api<{ message: string }>("/email-log/test", { method: "POST" });
      setMessage(result.message);
    } catch (err) {
      setError(errorText(err, "Could not send the test email."));
    }
    setTesting(false);
    load(status);
  };

  const retry = async (email: EmailLogEntry) => {
    setMessage("");
    setError("");
    try {
      await api(`/email-log/${email._id}/retry`, { method: "POST" });
      setMessage(`The email to ${email.to} is back in the queue.`);
      load(status);
    } catch (err) {
      setError(errorText(err, "Could not send the email again."));
    }
  };

  const open = async (email: EmailLogEntry) => {
    setError("");
    try {
      const result = await api<{ email: EmailLogEntry }>(`/email-log/${email._id}`);
      setOpened(result.email);
    } catch (err) {
      setError(errorText(err, "Could not open the email."));
    }
  };

  const queue = data?.queue;
  const bounceCheck = data?.bounceCheck;

  return (
    <div>
      <h2>Email Log</h2>
      <p className="portal-muted">Emails sent by the system, newest first, and those waiting to go out.</p>

      {queue && (
        <div className="portal-card email-summary">
          <div>
            <h3>Sending</h3>
            {queue.mode === "development" ? (
              <p>Development mode: emails are printed in the backend terminal, not sent.</p>
            ) : (
              <p>
                {queue.waiting > 0 ? <strong>{queue.waiting} waiting to be sent. </strong> : "Nothing waiting. "}
                Sent in the last hour: {queue.sentLastHour} of {queue.maxPerHour} allowed.
                {queue.waiting > 0 && queue.sentLastHour >= queue.maxPerHour && " The rest go out as the hour moves on."}
              </p>
            )}
          </div>
          <div>
            <h3>Bounce check</h3>
            {!bounceCheck?.enabled ? (
              <p>Off (no IMAP settings). Bounced emails aren't picked up.</p>
            ) : !bounceCheck.lastRunAt ? (
              <p>On. The first check runs a minute after the server starts, then every 15 minutes.</p>
            ) : bounceCheck.lastError ? (
              <p className="portal-error">
                Last check {formatDateTime(bounceCheck.lastRunAt)} failed: {bounceCheck.lastError}
              </p>
            ) : (
              <p>
                Last checked {formatDateTime(bounceCheck.lastRunAt)}
                {bounceCheck.lastFound ? `, found ${bounceCheck.lastFound} bounced.` : ", nothing new."}
              </p>
            )}
          </div>
          <div>
            <button type="button" className="portal-button" onClick={sendTest} disabled={testing}>
              {testing ? "Sending…" : "Send test email"}
            </button>
            <p className="portal-muted">Sends one email to your own address straight away.</p>
          </div>
        </div>
      )}

      <div className="portal-toolbar">
        <select value={status} onChange={(e) => changeStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All</option>
          <option value="queued">Waiting</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="bounced">Bounced</option>
          <option value="logged">Not sent (development mode)</option>
        </select>
      </div>

      {message && <p className="portal-success">{message}</p>}
      {error && <p className="portal-error" role="alert">{error}</p>}

      {opened && (
        <div className="portal-card email-preview">
          <div className="portal-heading">
            <div>
              <h3>{opened.subject}</h3>
              <p className="portal-muted">
                To {opened.to} · {formatDateTime(opened.createdAt)}
              </p>
            </div>
            <button type="button" className="portal-button portal-button--light" onClick={() => setOpened(null)}>
              Close
            </button>
          </div>
          {opened.html ? (
            // sandbox="" blocks scripts and forms; the HTML is built by the server with everything escaped.
            <iframe className="email-preview__frame" title="Email preview" sandbox="" srcDoc={opened.html} />
          ) : opened.text ? (
            <pre className="email-preview__text">{opened.text}</pre>
          ) : (
            <p className="portal-muted">This email is from before emails were kept in the log.</p>
          )}
        </div>
      )}

      {!data ? (
        !error && <p className="portal-muted">Loading…</p>
      ) : data.emails.length === 0 ? (
        <p className="portal-muted">No emails{status ? " with this status" : " yet"}.</p>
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
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.emails.map((email) => (
                <tr key={email._id} className={opened?._id === email._id ? "is-selected" : undefined}>
                  <td>{formatDateTime(email.createdAt)}</td>
                  <td>{email.to}</td>
                  <td>{email.subject}</td>
                  <td>{categoryNames[email.category] ?? email.category}</td>
                  <td>
                    <span className={`portal-status portal-status--${email.status}`}>{statusNames[email.status]}</span>
                    {email.status === "queued" && email.attempts ? (
                      <small> next try {formatDateTime(email.nextAttemptAt)}</small>
                    ) : null}
                    {email.error && <small className="portal-error"> {email.error}</small>}
                  </td>
                  <td className="portal-table__actions">
                    <button type="button" onClick={() => open(email)}>View</button>
                    {email.status === "failed" && queue?.mode === "live" && (
                      <button type="button" onClick={() => retry(email)}>Send again</button>
                    )}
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
