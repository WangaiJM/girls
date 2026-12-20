// Portal home page: latest announcements and quick links for the user's role.
// (A nicer dashboard design is planned — see "Planned improvements" in docs/README.md.)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Announcement } from "../api/types";
import { useAuth } from "../auth/authContext";
import AnnouncementList from "./announcements/AnnouncementList";

const Dashboard = () => {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    api<{ announcements: Announcement[] }>("/announcements")
      .then((data) => setAnnouncements(data.announcements.slice(0, 3)))
      .catch(() => setAnnouncements([]));
  }, []);

  // Only admins can read website messages.
  useEffect(() => {
    if (user?.role !== "admin") return;
    api<{ unreadCount: number }>("/contact?unread=true")
      .then((data) => setUnreadMessages(data.unreadCount))
      .catch(() => setUnreadMessages(0));
  }, [user?.role]);

  if (!user) return null;
  const canPost = user.role === "admin" || user.role === "staff";

  return (
    <div>
      <h2>Welcome, {user.firstName}</h2>
      <p className="portal-muted">
        This is your school portal. More features — results, timetable, fees and the school calendar — will
        appear here as they are added.
      </p>

      <div className="portal-cards">
        <Link to="/portal/announcements" className="portal-card portal-card--link">
          <h3>Announcements</h3>
          <p>Read the latest news and notices from the school.</p>
        </Link>
        {canPost && (
          <Link to="/portal/students" className="portal-card portal-card--link">
            <h3>Students</h3>
            <p>Find student records, classes and parent contacts.</p>
          </Link>
        )}
        {canPost && (
          <Link to="/portal/marks" className="portal-card portal-card--link">
            <h3>Enter marks</h3>
            <p>Enter CAT and exam marks for the classes and subjects you teach.</p>
          </Link>
        )}
        {(user.role === "parent" || user.role === "student") && (
          <Link to="/portal/my-results" className="portal-card portal-card--link">
            <h3>{user.role === "parent" ? "Results" : "My results"}</h3>
            <p>See report cards once the school releases the marks.</p>
          </Link>
        )}
        {(user.role === "parent" || user.role === "student") && (
          <Link to="/portal/my-students" className="portal-card portal-card--link">
            <h3>{user.role === "parent" ? "My daughters" : "My details"}</h3>
            <p>{user.role === "parent" ? "See your daughters' class and subjects." : "See your class, pathway and subjects."}</p>
          </Link>
        )}
        {canPost && (
          <Link to="/portal/announcements/manage" className="portal-card portal-card--link">
            <h3>Post an announcement</h3>
            <p>Share news with staff, students, parents or the public website.</p>
          </Link>
        )}
        {user.role === "admin" && (
          <>
            <Link to="/portal/messages" className="portal-card portal-card--link">
              <h3>Website messages {unreadMessages > 0 && <span className="portal-badge">{unreadMessages} new</span>}</h3>
              <p>Read and reply to messages sent through the Contact page.</p>
            </Link>
            <Link to="/portal/users" className="portal-card portal-card--link">
              <h3>Manage users</h3>
              <p>Create staff, student and parent accounts, reset passwords and deactivate accounts.</p>
            </Link>
          </>
        )}
      </div>

      <div className="portal-heading portal-heading--section">
        <h3>Latest announcements</h3>
        <Link to="/portal/announcements">See all</Link>
      </div>
      <AnnouncementList announcements={announcements} />
    </div>
  );
};

export default Dashboard;
