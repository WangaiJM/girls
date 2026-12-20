// The frame around every portal page: top bar, side menu (by role) and the page itself.
// The side menu is grouped into sections that open and close like dropdowns.
import "./portal.scss";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth, type Role } from "../auth/authContext";

type MenuLink = { to: string; label: string; roles: Role[] };
type MenuSection = { title: string; links: MenuLink[] };

const everyone: Role[] = ["admin", "staff", "student", "parent"];

// Add new portal pages here as modules are built: put each in the section it belongs to,
// or add a new section (e.g. "Students", "Academics", "Fees").
const menuSections: MenuSection[] = [
  {
    title: "Communication",
    links: [
      { to: "/portal/announcements", label: "Announcements", roles: everyone },
      { to: "/portal/announcements/manage", label: "Manage Announcements", roles: ["admin", "staff"] },
      { to: "/portal/messages", label: "Website Messages", roles: ["admin"] },
      { to: "/portal/email-log", label: "Email Log", roles: ["admin"] },
    ],
  },
  {
    title: "Planner",
    links: [
      { to: "/portal/calendar", label: "School Calendar", roles: everyone },
      { to: "/portal/todos", label: "My To-Do List", roles: everyone },
    ],
  },
  {
    title: "Students",
    links: [
      { to: "/portal/students", label: "Students", roles: ["admin", "staff"] },
      { to: "/portal/classes", label: "Classes", roles: ["admin", "staff"] },
      { to: "/portal/students/import", label: "Import Students", roles: ["admin"] },
      { to: "/portal/promotion", label: "Year-End Promotion", roles: ["admin"] },
      { to: "/portal/my-students", label: "My Daughters", roles: ["parent"] },
      { to: "/portal/my-students", label: "My Details", roles: ["student"] },
    ],
  },
  {
    title: "Academics",
    links: [
      { to: "/portal/marks", label: "Enter Marks", roles: ["admin", "staff"] },
      { to: "/portal/assessments", label: "Assessments", roles: ["admin", "staff"] },
      { to: "/portal/subjects", label: "Subjects", roles: ["admin", "staff"] },
      { to: "/portal/subject-teachers", label: "Subject Teachers", roles: ["admin", "staff"] },
      { to: "/portal/grading-scale", label: "Grading Scale", roles: ["admin", "staff"] },
      { to: "/portal/my-results", label: "Results", roles: ["parent"] },
      { to: "/portal/my-results", label: "My Results", roles: ["student"] },
    ],
  },
  {
    title: "Timetable & Attendance",
    links: [
      { to: "/portal/attendance", label: "Take Attendance", roles: ["admin", "staff"] },
      { to: "/portal/attendance/reports", label: "Attendance Reports", roles: ["admin", "staff"] },
      { to: "/portal/my-attendance", label: "Attendance", roles: ["parent"] },
      { to: "/portal/my-attendance", label: "My Attendance", roles: ["student"] },
      { to: "/portal/my-timetable", label: "My Timetable", roles: everyone },
      { to: "/portal/timetables", label: "Class Timetables", roles: ["admin", "staff"] },
      { to: "/portal/bell-times", label: "Bell Times", roles: ["admin", "staff"] },
    ],
  },
  {
    title: "Website",
    links: [
      { to: "/portal/site", label: "Website Pages", roles: ["admin"] },
      { to: "/portal/media", label: "Media Library", roles: ["admin"] },
    ],
  },
  {
    title: "User Management",
    links: [{ to: "/portal/users", label: "Users", roles: ["admin"] }],
  },
  {
    title: "My Account",
    links: [{ to: "/portal/change-password", label: "Change Password", roles: everyone }],
  },
];

const roleNames: Record<Role, string> = {
  admin: "Administrator",
  staff: "Staff",
  student: "Student",
  parent: "Parent",
};

const PortalLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Sections the user has opened or closed by clicking. Sections they haven't touched
  // are open only if they contain the page being viewed.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  // On phones the whole menu hides behind a "Menu" button.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  // Only the links this user's role may see; drop sections that end up empty.
  const sections = menuSections
    .map((section) => ({ ...section, links: section.links.filter((link) => link.roles.includes(user.role)) }))
    .filter((section) => section.links.length > 0);

  const isSectionOpen = (section: MenuSection) => {
    if (section.title in toggled) return toggled[section.title];
    return section.links.some((link) => link.to === pathname);
  };

  const toggleSection = (section: MenuSection) => {
    setToggled({ ...toggled, [section.title]: !isSectionOpen(section) });
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <div className="portal">
      <header className="portal__topbar">
        <Link to="/" className="portal__brand">Petal Girls School · Portal</Link>
        <div className="portal__user">
          <span>
            {user.firstName} {user.lastName}
            <small>{user.role === "staff" && user.position ? user.position : roleNames[user.role]}</small>
          </span>
          <button type="button" className="portal-button portal-button--light" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>

      <div className="portal__body">
        <nav className={`portal__menu${mobileMenuOpen ? " is-open" : ""}`} aria-label="Portal menu">
          <button
            type="button"
            className="portal__menu-toggle"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            ☰ Menu
          </button>

          <div className="portal__menu-items">
            <NavLink to="/portal" end className="portal__menu-home" onClick={closeMobileMenu}>
              Dashboard
            </NavLink>

            {sections.map((section) => {
              const open = isSectionOpen(section);
              const listId = `menu-${section.title.toLowerCase().replace(/\s+/g, "-")}`;
              return (
                <div key={section.title} className="portal__menu-section">
                  <button
                    type="button"
                    className="portal__menu-heading"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggleSection(section)}
                  >
                    {section.title}
                    <span aria-hidden="true">{open ? "▾" : "▸"}</span>
                  </button>
                  {open && (
                    <ul id={listId}>
                      {section.links.map((link) => (
                        <li key={link.label}>
                          <NavLink to={link.to} end onClick={closeMobileMenu}>
                            {link.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        <main className="portal__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default PortalLayout;
