// Super admin: the emails the system sent or is about to send (the email log is also the outbox).
// Tiles show the queue (big mailings go out over a few hours, within the mailbox's hourly limit) and
// recent failures; a bulk mailing is one row that opens to list its emails; any email opens in a side panel.
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { EmailLogEntry, EmailLogRow, EmailLogSummary, EmailMailingRow } from "../../api/types";
import { formatDateTime } from "../../utils/date";
import EmailViewer from "./EmailViewer";
import {
  categoryNames,
  emailLogQuery,
  emptyFilters,
  mailingCountParts,
  shortWhen,
  statusNames,
  statusTabs,
  type EmailFilters,
} from "./emailLogOptions";

type LogResponse = { rows: EmailLogRow[]; hasMore: boolean; next?: string; summary: EmailLogSummary };
type MailingEmails = { emails: EmailLogEntry[]; matching: number };

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

const EmailLog = () => {
  const [filters, setFilters] = useState<EmailFilters>(emptyFilters);
  const [rows, setRows] = useState<EmailLogRow[]>([]);
  const [next, setNext] = useState<string | undefined>();
  const [summary, setSummary] = useState<EmailLogSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  // The mailings opened in the list, with their emails once loaded (null while loading).
  const [mailings, setMailings] = useState<Record<string, MailingEmails | null>>({});

  // Load the newest rows once when the page opens.
  useEffect(() => {
    api<LogResponse>(emailLogQuery("/email-log", emptyFilters))
      .then((data) => {
        setRows(data.rows);
        setNext(data.next);
        setSummary(data.summary);
      })
      .catch((err) => setError(errorText(err, "Could not load the email log.")))
      .finally(() => setLoading(false));
  }, []);

  // more: add the next 50 below the ones shown; otherwise start again with these filters.
  const load = async (useFilters: EmailFilters, more = false) => {
    setLoading(true);
    try {
      const data = await api<LogResponse>(emailLogQuery("/email-log", useFilters, more ? next : undefined));
      setRows(more ? [...rows, ...data.rows] : data.rows);
      setNext(data.next);
      setSummary(data.summary);
      if (!more) setMailings({});
      setError("");
    } catch (err) {
      setError(errorText(err, "Could not load the email log."));
    }
    setLoading(false);
  };

  // Tabs and the type list apply at once; the search box and dates when "Show" is pressed.
  const applyNow = (field: keyof EmailFilters, value: string) => {
    const changed = { ...filters, [field]: value };
    setFilters(changed);
    load(changed);
  };
  const search = (event: FormEvent) => {
    event.preventDefault();
    load(filters);
  };
  const clearFilters = () => {
    setFilters(emptyFilters);
    load(emptyFilters);
  };
  const filtered = filters.category || filters.q.trim() || filters.from || filters.to;

  const toggleMailing = async (row: EmailMailingRow) => {
    if (row.batch in mailings) {
      const rest = { ...mailings };
      delete rest[row.batch];
      setMailings(rest);
      return;
    }
    setMailings((current) => ({ ...current, [row.batch]: null }));
    try {
      // Inside a mailing, the status tab and the search still apply.
      const path = emailLogQuery(`/email-log/mailings/${encodeURIComponent(row.batch)}`, {
        ...emptyFilters,
        status: filters.status,
        q: filters.q,
      });
      const data = await api<MailingEmails>(path);
      setMailings((current) => ({ ...current, [row.batch]: data }));
    } catch (err) {
      setError(errorText(err, "Could not open the mailing."));
    }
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
    load(filters);
  };

  const live = summary?.mode === "live";
  const counts = summary?.statusCounts ?? {};
  const tabCount = (value: string) =>
    value === ""
      ? Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0)
      : value === "queued"
        ? (counts.queued ?? 0) + (counts.sending ?? 0)
        : (counts[value as keyof typeof counts] ?? 0);
  // "Not sent" only matters in development mode, or if such emails exist.
  const tabs = statusTabs.filter((t) => t.value !== "logged" || !live || tabCount("logged") > 0);
  const bounceCheck = summary?.bounceCheck;

  // One email as a table row (also used for the emails inside an opened mailing).
  const emailRow = (email: EmailLogEntry, inMailing = false) => (
    <tr
      key={email._id}
      className={`email-log__row${inMailing ? " email-log__row--inner" : ""}${openedId === email._id ? " is-selected" : ""}`}
      onClick={() => setOpenedId(email._id)}
    >
      <td className="email-log__when">{shortWhen(email.createdAt)}</td>
      <td className="email-log__to">{email.to}</td>
      <td>
        <button type="button" className="email-log__open" onClick={() => setOpenedId(email._id)}>
          {inMailing ? (
            <span className="portal-muted">View email</span>
          ) : (
            <>
              {email.subject}
              <small>{categoryNames[email.category] ?? email.category}</small>
            </>
          )}
          <span className="email-log__to-small">{email.to}</span>
        </button>
      </td>
      <td>
        <span className={`portal-status portal-status--${email.status}`} title={email.error}>
          {statusNames[email.status]}
        </span>
      </td>
    </tr>
  );

  return (
    <div className="email-log">
      <div className="portal-heading">
        <div className="email-log__title">
          <h2>Email Log</h2>
          {summary && (
            <span className={`email-log__mode email-log__mode--${summary.mode}`}>
              {live ? "Sending live" : "Development mode: emails are not sent"}
            </span>
          )}
        </div>
        <button type="button" className="portal-button" onClick={sendTest} disabled={testing}>
          {testing ? "Sending…" : "Send test email"}
        </button>
      </div>
      <p className="portal-muted">
        Every email the system sends, newest first. A mailing to many people is one row: open it to see each email.
        The test email goes straight away to the test address set on the server (MAIL_TEST_TO), or to your own address if none is set.
      </p>

      {summary && (
        <>
          <div className="dash-tiles email-log__tiles">
            <div className="dash-tile dash-tile--lavender">
              <span className="dash-tile__label">Waiting</span>
              <span className="dash-tile__value">{summary.waiting}</span>
              <span className="dash-tile__note">
                {summary.waiting > 0 && summary.sentLastHour >= summary.maxPerHour
                  ? "The rest go out as the hour moves on"
                  : "In the queue to be sent"}
              </span>
            </div>
            <div className="dash-tile dash-tile--blue">
              <span className="dash-tile__label">Sent this hour</span>
              <span className="dash-tile__value">{summary.sentLastHour}</span>
              <span className="dash-tile__note">of {summary.maxPerHour} allowed</span>
            </div>
            <div className="dash-tile dash-tile--pink">
              <span className="dash-tile__label">Failed</span>
              <span className="dash-tile__value">{summary.failedWeek}</span>
              <span className="dash-tile__note">in the last 7 days</span>
            </div>
            <div className="dash-tile dash-tile--peach">
              <span className="dash-tile__label">Bounced</span>
              <span className="dash-tile__value">{summary.bouncedWeek}</span>
              <span className="dash-tile__note">in the last 7 days</span>
            </div>
          </div>
          <p className={`email-log__bounce ${bounceCheck?.lastError ? "portal-error" : "portal-muted"}`}>
            Bounce check:{" "}
            {!bounceCheck?.enabled
              ? "off (no IMAP settings), so bounced emails aren't picked up."
              : !bounceCheck.lastRunAt
                ? "on. The first check runs a minute after the server starts, then every 15 minutes."
                : bounceCheck.lastError
                  ? `the last check (${formatDateTime(bounceCheck.lastRunAt)}) failed: ${bounceCheck.lastError}`
                  : `last checked ${formatDateTime(bounceCheck.lastRunAt)}, ${
                      bounceCheck.lastFound ? `found ${bounceCheck.lastFound} bounced.` : "nothing new."
                    }`}
          </p>
        </>
      )}

      <div className="dash-tabs dash-tabs--pills" role="tablist" aria-label="Status">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={filters.status === t.value}
            className={filters.status === t.value ? "is-active" : undefined}
            onClick={() => applyNow("status", t.value)}
          >
            {t.label}
            {summary && <small>{tabCount(t.value)}</small>}
          </button>
        ))}
      </div>

      <form className="portal-toolbar" onSubmit={search}>
        <input
          type="search"
          placeholder="Address or subject"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          aria-label="Search address or subject"
        />
        <select value={filters.category} onChange={(e) => applyNow("category", e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {Object.entries(categoryNames).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <label className="fee-date-label">
          From
          <input
            type="date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          />
        </label>
        <label className="fee-date-label">
          To
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          />
        </label>
        <button className="portal-button portal-button--light" type="submit">Show</button>
        {filtered && (
          <button className="link-button" type="button" onClick={clearFilters}>Clear</button>
        )}
      </form>

      {message && <p className="portal-success">{message}</p>}
      {error && <p className="portal-error" role="alert">{error}</p>}

      {rows.length === 0 ? (
        <p className="portal-muted">
          {loading ? "Loading…" : filtered || filters.status ? "No emails match." : "No emails yet."}
        </p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table email-log__table">
            <thead>
              <tr>
                <th>When</th>
                <th className="email-log__to">To</th>
                <th>Subject</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                if (row.kind === "email") return emailRow(row);
                const opened = row.batch in mailings;
                const inside = mailings[row.batch];
                return (
                  <Fragment key={row.key}>
                    <tr
                      className={`email-log__row email-log__row--mailing${opened ? " is-open" : ""}`}
                      onClick={() => toggleMailing(row)}
                    >
                      <td className="email-log__when">{shortWhen(row.lastAt)}</td>
                      <td className="email-log__to">
                        {row.total} {row.total === 1 ? "person" : "people"}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="email-log__open"
                          aria-expanded={opened}
                          onClick={(event) => {
                            event.stopPropagation(); // the row's own click would toggle it back
                            toggleMailing(row);
                          }}
                        >
                          <span className="email-log__arrow" aria-hidden="true">{opened ? "▾" : "▸"}</span>
                          {row.subject}
                          <small>
                            Mailing · {categoryNames[row.category] ?? row.category} · {row.total}{" "}
                            {row.total === 1 ? "email" : "emails"}
                            {row.matching < row.total && `, ${row.matching} match`}
                          </small>
                        </button>
                      </td>
                      <td>
                        <span className="email-log__counts">
                          {mailingCountParts(row.counts).map((part) => (
                            <span key={part.status} className={`portal-status portal-status--${part.status}`}>
                              {part.text}
                            </span>
                          ))}
                        </span>
                      </td>
                    </tr>
                    {opened &&
                      (!inside ? (
                        <tr className="email-log__row--inner">
                          <td colSpan={4} className="portal-muted">Loading…</td>
                        </tr>
                      ) : (
                        <>
                          {inside.emails.map((email) => emailRow(email, true))}
                          {inside.matching > inside.emails.length && (
                            <tr className="email-log__row--inner">
                              <td colSpan={4} className="portal-muted">
                                Showing the newest {inside.emails.length} of {inside.matching}. Search for an address to
                                find one.
                              </td>
                            </tr>
                          )}
                        </>
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {next && (
        <p>
          <button
            className="portal-button portal-button--light"
            type="button"
            onClick={() => load(filters, true)}
            disabled={loading}
          >
            {loading ? "Loading…" : "Show older"}
          </button>
        </p>
      )}

      {openedId && (
        <EmailViewer
          key={openedId}
          id={openedId}
          live={live}
          onClose={() => setOpenedId(null)}
          onRetried={(text) => {
            setMessage(text);
            load(filters);
          }}
        />
      )}
    </div>
  );
};

export default EmailLog;
