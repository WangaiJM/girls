// Admin and staff: post, edit and delete announcements, including scheduled and expired ones.
// Staff can change only their own announcements; admins can change any.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Announcement } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { formatDate } from "../../utils/date";
import AnnouncementForm from "./AnnouncementForm";

const audienceNames: Record<string, string> = {
  public: "Website",
  staff: "Staff",
  student: "Students",
  parent: "Parents",
};

// "Scheduled", "Live" or "Expired", worked out from the dates.
function statusOf(item: Announcement) {
  const now = new Date();
  if (new Date(item.publishAt) > now) return "Scheduled";
  if (item.expiresAt && new Date(item.expiresAt) <= now) return "Expired";
  return "Live";
}

// e.g. "emailed to 120 · 3 waiting · 1 failed". Big mailings go out over a few hours
// because the school's mailbox may only send so many emails an hour.
function mailingText(item: Announcement) {
  const parts = [`emailed to ${item.emailedCount}`];
  const progress = item.emailProgress;
  if (progress?.waiting) parts.push(`${progress.waiting} waiting`);
  if (progress?.failed) parts.push(`${progress.failed} failed`);
  if (progress?.bounced) parts.push(`${progress.bounced} bounced`);
  return parts.join(" · ");
}

const ManageAnnouncements = () => {
  const { user } = useAuth();

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showNewForm, setShowNewForm] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);

  const loadAnnouncements = async () => {
    try {
      const data = await api<{ announcements: Announcement[] }>("/announcements/manage");
      setAnnouncements(data.announcements);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load announcements.");
    } finally {
      setLoading(false);
    }
  };

  // Load the list once when the page opens.
  useEffect(() => {
    api<{ announcements: Announcement[] }>("/announcements/manage")
      .then((data) => setAnnouncements(data.announcements))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load announcements."))
      .finally(() => setLoading(false));
  }, []);

  const canChange = (item: Announcement) => user?.role === "admin" || item.authorId === user?.id;

  const closeForms = () => {
    setShowNewForm(false);
    setEditing(null);
  };

  const handleSaved = async (savedMessage: string) => {
    closeForms();
    setMessage(savedMessage);
    await loadAnnouncements();
  };

  const openEdit = (item: Announcement) => {
    setShowNewForm(false);
    setEditing(item);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteAnnouncement = async (item: Announcement) => {
    if (!window.confirm(`Delete the announcement "${item.title}"? This cannot be undone.`)) return;
    setMessage("");
    try {
      await api(`/announcements/${item.id}`, { method: "DELETE" });
      if (editing?.id === item.id) closeForms();
      setMessage("Announcement deleted.");
      await loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the announcement.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Manage Announcements</h2>
        {!showNewForm && (
          <button
            type="button"
            className="portal-button"
            onClick={() => {
              setEditing(null);
              setShowNewForm(true);
              setMessage("");
            }}
          >
            New announcement
          </button>
        )}
      </div>
      <p className="portal-muted">
        <Link to="/portal/announcements">← Back to announcements</Link>
      </p>

      {showNewForm && <AnnouncementForm onSaved={handleSaved} onCancel={closeForms} />}
      {editing && (
        <AnnouncementForm key={editing.id} announcement={editing} onSaved={handleSaved} onCancel={closeForms} />
      )}

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : announcements.length === 0 ? (
        <p className="portal-muted">No announcements yet. Post the first one with “New announcement”.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Audience</th>
                <th>Status</th>
                <th>Publish</th>
                <th>Hide after</th>
                <th>Posted by</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {announcements.map((item) => (
                <tr key={item.id} className={editing?.id === item.id ? "is-selected" : undefined}>
                  <td>
                    {item.pinned && <span className="portal-badge">Important</span>} {item.title}
                    {item.attachments?.length > 0 && (
                      <small> · {item.attachments.length} attachment{item.attachments.length === 1 ? "" : "s"}</small>
                    )}
                    {item.emailedCount > 0 && <small> · {mailingText(item)}</small>}
                  </td>
                  <td>{item.audience.map((value) => audienceNames[value]).join(", ")}</td>
                  <td>
                    <span className={`portal-status portal-status--${statusOf(item).toLowerCase()}`}>
                      {statusOf(item)}
                    </span>
                  </td>
                  <td>{formatDate(item.publishAt)}</td>
                  <td>{formatDate(item.expiresAt) || "—"}</td>
                  <td>{item.authorName}</td>
                  <td className="portal-table__actions">
                    {canChange(item) ? (
                      <>
                        <button type="button" onClick={() => openEdit(item)}>Edit</button>
                        <button type="button" className="danger" onClick={() => deleteAnnouncement(item)}>
                          Delete
                        </button>
                      </>
                    ) : (
                      <small>—</small>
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

export default ManageAnnouncements;
