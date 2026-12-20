// Announcements for the logged-in user's role (admins see all).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Announcement } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import AnnouncementList from "./AnnouncementList";

const Announcements = () => {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ announcements: Announcement[] }>("/announcements")
      .then((data) => setAnnouncements(data.announcements))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load announcements."))
      .finally(() => setLoading(false));
  }, []);

  const canManage = user?.role === "admin" || user?.role === "staff";

  return (
    <div>
      <div className="portal-heading">
        <h2>Announcements</h2>
        {canManage && (
          <Link className="portal-button" to="/portal/announcements/manage">
            Post / manage
          </Link>
        )}
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {loading ? <p className="portal-muted">Loading…</p> : <AnnouncementList announcements={announcements} />}
    </div>
  );
};

export default Announcements;
