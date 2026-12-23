// Admin: messages sent through the website's Contact page.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/authContext";
import { contactReplyDraft } from "../mailbox/mailboxOptions";
import type { ContactMessage } from "../../api/types";
import { formatDateTime } from "../../utils/date";

const Messages = () => {
  // Whoever can open principal@ in the portal replies from there; other admins use their mail app.
  const { user } = useAuth();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMessages = async (unread = onlyUnread) => {
    try {
      const data = await api<{ messages: ContactMessage[]; unreadCount: number }>(
        `/contact${unread ? "?unread=true" : ""}`,
      );
      setMessages(data.messages);
      setUnreadCount(data.unreadCount);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  };

  // Load the list once when the page opens.
  useEffect(() => {
    api<{ messages: ContactMessage[]; unreadCount: number }>("/contact")
      .then((data) => {
        setMessages(data.messages);
        setUnreadCount(data.unreadCount);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load messages."))
      .finally(() => setLoading(false));
  }, []);

  // Check for new messages every 30 seconds while this page is open.
  useEffect(() => {
    const timer = setInterval(() => {
      api<{ messages: ContactMessage[]; unreadCount: number }>(`/contact${onlyUnread ? "?unread=true" : ""}`)
        .then((data) => {
          setMessages(data.messages);
          setUnreadCount(data.unreadCount);
        })
        .catch(() => undefined); // keep showing the current list if a check fails
    }, 30000);
    return () => clearInterval(timer);
  }, [onlyUnread]);

  const changeFilter = (unread: boolean) => {
    setOnlyUnread(unread);
    loadMessages(unread);
  };

  const setRead = async (message: ContactMessage, isRead: boolean) => {
    try {
      await api(`/contact/${message._id}`, { method: "PATCH", body: { isRead } });
      await loadMessages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the message.");
    }
  };

  // Opening a message marks it as read.
  const toggleOpen = (message: ContactMessage) => {
    const opening = openId !== message._id;
    setOpenId(opening ? message._id : null);
    if (opening && !message.isRead) setRead(message, true);
  };

  const deleteMessage = async (message: ContactMessage) => {
    if (!window.confirm(`Delete the message from ${message.firstName} ${message.lastName}?`)) return;
    try {
      await api(`/contact/${message._id}`, { method: "DELETE" });
      await loadMessages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the message.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Website Messages</h2>
        <span className="portal-heading__side">
          <span className="portal-muted">{unreadCount} unread</span>
          <button type="button" className="portal-button portal-button--light" onClick={() => loadMessages()}>
            Refresh
          </button>
        </span>
      </div>

      <div className="portal-toolbar">
        <select
          value={onlyUnread ? "unread" : "all"}
          onChange={(e) => changeFilter(e.target.value === "unread")}
          aria-label="Show"
        >
          <option value="all">All messages</option>
          <option value="unread">Unread only</option>
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : messages.length === 0 ? (
        <p className="portal-muted">No messages.</p>
      ) : (
        <div className="message-list">
          {messages.map((message) => (
            <article key={message._id} className={`portal-card message${message.isRead ? "" : " message--unread"}`}>
              <button type="button" className="message__summary" onClick={() => toggleOpen(message)}>
                <span>
                  <strong>
                    {message.isSpam && <span className="portal-badge portal-badge--grey">Possible spam</span>}{" "}
                    {message.repliedAt && <span className="portal-badge portal-badge--grey">Replied</span>}{" "}
                    {message.subject}
                  </strong>
                  <small>
                    {message.firstName} {message.lastName} · {formatDateTime(message.createdAt)}
                  </small>
                </span>
                <span aria-hidden="true">{openId === message._id ? "▲" : "▼"}</span>
              </button>

              {openId === message._id && (
                <div className="message__details">
                  <p>
                    <strong>Email:</strong> <a href={`mailto:${message.email}?subject=Re: ${message.subject}`}>{message.email}</a>
                    {"  ·  "}
                    <strong>Phone:</strong> <a href={`tel:${message.phone}`}>{message.phone}</a>
                  </p>
                  {message.isSpam && (
                    <p className="portal-notice">
                      This message filled in a hidden field that only spam bots normally see, so no emails were
                      sent for it. Browser autofill can occasionally cause this — if it looks genuine, reply by email.
                    </p>
                  )}
                  <p className="message__body">{message.message}</p>
                  {message.repliedAt && (
                    <p className="portal-muted">Replied from Principal's Email on {formatDateTime(message.repliedAt)}.</p>
                  )}
                  <div className="portal-table__actions">
                    {user?.canUseMailbox ? (
                      <Link className="portal-button" to="/portal/mailbox" state={{ draft: contactReplyDraft(message) }}>
                        Reply from principal@
                      </Link>
                    ) : (
                      <a className="portal-button" href={`mailto:${message.email}?subject=Re: ${message.subject}`}>
                        Reply by email
                      </a>
                    )}{" "}
                    <button type="button" onClick={() => setRead(message, false)}>Mark as unread</button>
                    <button type="button" className="danger" onClick={() => deleteMessage(message)}>Delete</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default Messages;
