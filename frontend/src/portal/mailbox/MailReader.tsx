// Side panel on the Principal's Email page: one email, its attachments, and what can be done with it.
// Esc, ✕ or the dimmed page closes it (same panel as the Email Log's viewer).
import { useEffect, useRef, useState } from "react";
import { api, downloadApiFile } from "../../api/client";
import type { MailMessage } from "../../api/types";
import { formatDateTime } from "../../utils/date";
import { addressLine, fileSize, forwardDraft, frameDocument, hasRemotePictures, replyDraft, type Draft } from "./mailboxOptions";

type Props = {
  folder: string;
  folderUse: string; // the folder's special use, e.g. "\\Trash"
  uid: number;
  ownAddress: string;
  onClose: () => void;
  onWrite: (draft: Draft) => void;
  onChanged: (message: string, closeReader: boolean) => void;
};

const MailReader = ({ folder, folderUse, uid, ownAddress, onClose, onWrite, onChanged }: Props) => {
  const [message, setMessage] = useState<MailMessage | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPictures, setShowPictures] = useState(false);
  const [showText, setShowText] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const query = `folder=${encodeURIComponent(folder)}`;

  // The page gives each email its own reader (key), so this loads once.
  useEffect(() => {
    api<{ message: MailMessage }>(`/mailbox/messages/${uid}?${query}`)
      .then((data) => setMessage(data.message))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the email."));
  }, [uid, query]);

  // Esc closes; focus moves into the panel and back afterwards; the page behind doesn't scroll.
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

  const act = async (work: () => Promise<{ message: string }>, closeReader: boolean) => {
    setBusy(true);
    setError("");
    try {
      const data = await work();
      onChanged(data.message, closeReader);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
      setBusy(false);
    }
  };

  const markUnread = () =>
    act(() => api(`/mailbox/messages/${uid}`, { method: "PATCH", body: { folder, seen: false } }), true);

  const toggleStar = () =>
    message &&
    act(async () => {
      await api(`/mailbox/messages/${uid}`, { method: "PATCH", body: { folder, flagged: !message.flagged } });
      setMessage({ ...message, flagged: !message.flagged });
      setBusy(false);
      return { message: message.flagged ? "Star removed." : "Starred." };
    }, false);

  const inTrash = folderUse === "\\Trash";
  const trash = () => {
    if (inTrash && !window.confirm("Delete this email for good? It can't be brought back.")) return;
    act(() => api(`/mailbox/messages/${uid}/trash`, { method: "POST", body: { folder } }), true);
  };

  const toInbox = () => act(() => api(`/mailbox/messages/${uid}/inbox`, { method: "POST", body: { folder } }), true);

  const download = async (index: number) => {
    setError("");
    try {
      await downloadApiFile(`/mailbox/messages/${uid}/attachments/${index}?${query}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the attachment.");
    }
  };

  const showHtml = Boolean(message?.html) && !showText;
  const canMoveToInbox = folder !== "INBOX" && folderUse !== "\\Sent" && folderUse !== "\\Drafts";

  return (
    <div className="email-viewer" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="email-viewer__panel mail-reader" role="dialog" aria-modal="true" aria-label={message?.subject || "Email"}>
        <header className="email-viewer__head">
          <h3>{message ? message.subject || "(no subject)" : "Email"}</h3>
          <button ref={closeRef} type="button" className="email-viewer__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {error && <p className="portal-error" role="alert">{error}</p>}
        {!message ? (
          !error && <p className="portal-muted">Loading…</p>
        ) : (
          <>
            <dl className="email-viewer__details">
              <dt>From</dt>
              <dd>{addressLine(message.from)}</dd>
              <dt>To</dt>
              <dd>{addressLine(message.to) || "—"}</dd>
              {message.cc.length > 0 && (
                <>
                  <dt>Cc</dt>
                  <dd>{addressLine(message.cc)}</dd>
                </>
              )}
              <dt>Date</dt>
              <dd>{formatDateTime(message.date)}</dd>
            </dl>

            <div className="mail-reader__actions">
              <button type="button" className="portal-button" onClick={() => onWrite(replyDraft(message, false, ownAddress))} disabled={busy}>
                Reply
              </button>
              <button type="button" className="portal-button portal-button--light" onClick={() => onWrite(replyDraft(message, true, ownAddress))} disabled={busy}>
                Reply all
              </button>
              <button type="button" className="portal-button portal-button--light" onClick={() => onWrite(forwardDraft(message))} disabled={busy}>
                Forward
              </button>
              <button type="button" className="link-button" onClick={toggleStar} disabled={busy}>
                {message.flagged ? "Remove star" : "Star"}
              </button>
              <button type="button" className="link-button" onClick={markUnread} disabled={busy}>
                Mark unread
              </button>
              {canMoveToInbox && (
                <button type="button" className="link-button" onClick={toInbox} disabled={busy}>
                  Move to Inbox
                </button>
              )}
              <button type="button" className="link-button mail-reader__delete" onClick={trash} disabled={busy}>
                {inTrash ? "Delete for good" : "Move to Trash"}
              </button>
            </div>

            {message.attachments.length > 0 && (
              <ul className="mail-reader__files">
                {message.attachments.map((file) => (
                  <li key={file.index}>
                    <button type="button" className="link-button" onClick={() => download(file.index)}>
                      📎 {file.filename}
                    </button>
                    <span className="portal-muted"> {fileSize(file.size)}</span>
                  </li>
                ))}
              </ul>
            )}

            {message.html && (
              <p className="mail-reader__view">
                {showHtml && !showPictures && hasRemotePictures(message.html) && (
                  <>
                    <span className="portal-muted">Pictures from the internet are hidden. </span>
                    <button type="button" className="link-button" onClick={() => setShowPictures(true)}>
                      Show pictures
                    </button>
                    <span className="portal-muted"> · </span>
                  </>
                )}
                <button type="button" className="link-button" onClick={() => setShowText(!showText)}>
                  {showText ? "Show the email as sent" : "Show plain text"}
                </button>
              </p>
            )}

            {showHtml ? (
              // No scripts, forms or access to the portal; links open in a new tab (frameDocument).
              <iframe
                className="email-viewer__frame mail-reader__frame"
                title="The email"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={frameDocument(message.html, showPictures)}
              />
            ) : (
              <pre className="email-viewer__text">{message.text || "(This email has no text.)"}</pre>
            )}
          </>
        )}
      </aside>
    </div>
  );
};

export default MailReader;
