// Side panel on the Email Log: one email's details, any error in full, the email as it was
// sent (HTML or plain text), and "Send again" for a failed one. Esc, ✕ or the dimmed page closes it.
import { useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import type { EmailLogEntry } from "../../api/types";
import { formatDateTime } from "../../utils/date";
import { categoryNames, statusNames } from "./emailLogOptions";

type Props = {
  id: string;
  live: boolean; // emails are really being sent, so a failed one can be sent again
  onClose: () => void;
  onRetried: (message: string) => void;
};

const EmailViewer = ({ id, live, onClose, onRetried }: Props) => {
  const [email, setEmail] = useState<EmailLogEntry | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"html" | "text">("html");
  const [retrying, setRetrying] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The parent gives each email its own viewer (key={id}), so this loads once.
  useEffect(() => {
    api<{ email: EmailLogEntry }>(`/email-log/${id}`)
      .then((data) => setEmail(data.email))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the email."));
  }, [id]);

  // Esc closes; focus moves into the panel and back to the row afterwards; the page behind doesn't scroll.
  const closeHandler = useRef(onClose);
  useEffect(() => {
    closeHandler.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeHandler.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  const retry = async () => {
    if (!email) return;
    setRetrying(true);
    setError("");
    try {
      const data = await api<{ email: EmailLogEntry }>(`/email-log/${email._id}/retry`, { method: "POST" });
      setEmail({ ...email, ...data.email, error: undefined });
      onRetried(`The email to ${email.to} is back in the queue.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the email again.");
    }
    setRetrying(false);
  };

  // The crest travels inside the sent email as an attached picture ("cid:…"), which a browser
  // can't show here, so the preview uses the website's own copy.
  const withLogo = (html?: string) => html?.replace(/cid:school-logo@[^"]+/g, "/logo.png");

  // Old emails (from before bodies were kept) have neither; plain-text only ones have no HTML.
  const showing = tab === "html" && email?.html ? "html" : "text";

  return (
    <div className="email-viewer" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="email-viewer__panel" role="dialog" aria-modal="true" aria-label={email?.subject ?? "Email"}>
        <header className="email-viewer__head">
          <h3>{email?.subject ?? "Email"}</h3>
          <button ref={closeRef} type="button" className="email-viewer__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {error && <p className="portal-error" role="alert">{error}</p>}
        {!email ? (
          !error && <p className="portal-muted">Loading…</p>
        ) : (
          <>
            <dl className="email-viewer__details">
              <dt>To</dt>
              <dd>{email.to}</dd>
              <dt>Type</dt>
              <dd>{categoryNames[email.category] ?? email.category}{email.batch && " (part of a mailing)"}</dd>
              <dt>Status</dt>
              <dd>
                <span className={`portal-status portal-status--${email.status}`}>{statusNames[email.status]}</span>
                {email.status === "logged" && <small className="portal-muted"> development mode: printed, not sent</small>}
              </dd>
              <dt>Created</dt>
              <dd>{formatDateTime(email.createdAt)}</dd>
              {email.sentAt && (
                <>
                  <dt>Sent</dt>
                  <dd>{formatDateTime(email.sentAt)}</dd>
                </>
              )}
              {email.bouncedAt && (
                <>
                  <dt>Bounced</dt>
                  <dd>{formatDateTime(email.bouncedAt)}</dd>
                </>
              )}
              {!!email.attempts && (
                <>
                  <dt>Attempts</dt>
                  <dd>
                    {email.attempts}
                    {(email.status === "queued" || email.status === "sending") && email.nextAttemptAt &&
                      `, next try ${formatDateTime(email.nextAttemptAt)}`}
                  </dd>
                </>
              )}
              {email.replyTo && (
                <>
                  <dt>Replies go to</dt>
                  <dd>{email.replyTo}</dd>
                </>
              )}
            </dl>

            {email.error && (
              <div className="email-viewer__error">
                <strong>{email.status === "bounced" ? "Why it bounced" : "What went wrong"}</strong>
                <p>{email.error}</p>
              </div>
            )}

            {email.status === "failed" && live && email.text && (
              <p>
                <button type="button" className="portal-button" onClick={retry} disabled={retrying}>
                  {retrying ? "Sending…" : "Send again"}
                </button>
              </p>
            )}

            {email.html || email.text ? (
              <>
                <div className="dash-tabs" role="tablist">
                  {email.html && (
                    <button type="button" role="tab" aria-selected={showing === "html"} className={showing === "html" ? "is-active" : undefined} onClick={() => setTab("html")}>
                      Email
                    </button>
                  )}
                  <button type="button" role="tab" aria-selected={showing === "text"} className={showing === "text" ? "is-active" : undefined} onClick={() => setTab("text")}>
                    Plain text
                  </button>
                </div>
                {showing === "html" ? (
                  // sandbox="" blocks scripts and forms; the HTML is built by the server with everything escaped.
                  <iframe className="email-viewer__frame" title="The email as sent" sandbox="" srcDoc={withLogo(email.html)} />
                ) : (
                  <pre className="email-viewer__text">{email.text}</pre>
                )}
              </>
            ) : (
              <p className="portal-muted">This email is from before emails were kept in the log, so it can't be shown.</p>
            )}
          </>
        )}
      </aside>
    </div>
  );
};

export default EmailViewer;
