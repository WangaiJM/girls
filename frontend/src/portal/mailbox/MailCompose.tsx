// Side panel for writing an email from principal@: new, reply, reply all or forward.
// Sent at once by the backend (not through the school's email queue); a copy goes to Sent.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import { fileSize, fileToBase64, MAX_ATTACHMENTS_BYTES, type Draft } from "./mailboxOptions";

type Props = {
  draft: Draft;
  onClose: () => void;
  onSent: (message: string) => void;
};

const MailCompose = ({ draft, onClose, onSent }: Props) => {
  const [to, setTo] = useState(draft.to);
  const [cc, setCc] = useState(draft.cc);
  const [subject, setSubject] = useState(draft.subject);
  const [text, setText] = useState(draft.text);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const firstBoxRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const changed = to !== draft.to || cc !== draft.cc || subject !== draft.subject || text !== draft.text || files.length > 0;
  // Asks before throwing away a half-written email.
  const close = () => {
    if (changed && !window.confirm("Close without sending? What you wrote will be lost.")) return;
    onClose();
  };

  const closeHandler = useRef(close);
  useEffect(() => {
    closeHandler.current = close;
  });
  // Focus: the To box for a new email or forward, the top of the message for a reply.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (draft.contactMessageId && textRef.current) {
      // A website message reply starts "Dear …,": put the cursor on the empty line after it.
      const at = draft.text.indexOf("\n\n") + 2;
      textRef.current.focus();
      textRef.current.setSelectionRange(at, at);
    } else if (draft.replyTo && textRef.current) {
      textRef.current.focus();
      textRef.current.setSelectionRange(0, 0);
    } else {
      firstBoxRef.current?.focus();
    }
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
  }, [draft.replyTo, draft.contactMessageId, draft.text]);

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  const addFiles = (picked: FileList | null) => {
    if (!picked) return;
    setFiles([...files, ...Array.from(picked)]);
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (totalBytes > MAX_ATTACHMENTS_BYTES) {
      setError("Attachments can be at most 10 MB together.");
      return;
    }
    setSending(true);
    try {
      const encoded = await Promise.all(
        files.map(async (file) => ({ filename: file.name, contentType: file.type || "application/octet-stream", data: await fileToBase64(file) })),
      );
      const body = {
        to,
        cc,
        subject,
        text,
        files: encoded,
        replyTo: draft.replyTo,
        forward: draft.forward && { folder: draft.forward.folder, uid: draft.forward.uid },
        contactMessageId: draft.contactMessageId,
      };
      const data = await api<{ message: string }>("/mailbox/send", { method: "POST", body });
      onSent(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the email.");
      setSending(false);
    }
  };

  const title = draft.replyTo || draft.contactMessageId ? "Reply" : draft.forward ? "Forward" : "New email";

  return (
    <div className="email-viewer" onClick={(event) => event.target === event.currentTarget && close()}>
      <aside className="email-viewer__panel mail-compose" role="dialog" aria-modal="true" aria-label={title}>
        <header className="email-viewer__head">
          <h3>{title}</h3>
          <button type="button" className="email-viewer__close" onClick={close} aria-label="Close">
            ×
          </button>
        </header>

        <form className="mail-compose__form" onSubmit={send}>
          <label className="portal-field">
            To
            <input ref={firstBoxRef} type="text" value={to} onChange={(event) => setTo(event.target.value)} placeholder="name@example.com, another@example.com" required />
          </label>
          <label className="portal-field">
            <span>
              Cc <span className="portal-muted">(optional)</span>
            </span>
            <input type="text" value={cc} onChange={(event) => setCc(event.target.value)} />
          </label>
          <label className="portal-field">
            Subject
            <input type="text" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={300} required />
          </label>
          <label className="portal-field">
            Message
            <textarea ref={textRef} rows={14} value={text} onChange={(event) => setText(event.target.value)} />
          </label>

          {draft.forward && draft.forward.files.length > 0 && (
            <p className="portal-muted">Sent along with it: {draft.forward.files.join(", ")}</p>
          )}

          <div className="mail-compose__files">
            <label className="portal-button portal-button--light">
              Attach files
              <input type="file" multiple hidden onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = ""; // so the same file can be picked again after removing it
              }} />
            </label>
            {files.length > 0 && (
              <ul>
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    📎 {file.name} <span className="portal-muted">{fileSize(file.size)}</span>{" "}
                    <button type="button" className="link-button" onClick={() => setFiles(files.filter((_, i) => i !== index))}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {totalBytes > MAX_ATTACHMENTS_BYTES && <p className="portal-error">Attachments can be at most 10 MB together.</p>}
          </div>

          {error && <p className="portal-error" role="alert">{error}</p>}

          <div className="mail-compose__send">
            <button type="submit" className="portal-button" disabled={sending}>
              {sending ? "Sending…" : "Send"}
            </button>
            <button type="button" className="link-button" onClick={close} disabled={sending}>
              Cancel
            </button>
            <span className="portal-muted">Sent from the principal@ address.</span>
          </div>
        </form>
      </aside>
    </div>
  );
};

export default MailCompose;
