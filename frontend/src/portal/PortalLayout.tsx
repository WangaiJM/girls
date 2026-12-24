// The frame around every portal page: a white panel with the side menu (by role) on the left,
// and a top row (search, notifications, user) above the page itself.
// The side menu is grouped into sections that open and close like dropdowns.
// On phones and tablets the menu slides in from the left behind a menu button.
// On computers it can be shrunk to icons only; a section's pages then pop out beside its icon.
import "./portal.scss";
import { useEffect, useRef, useState, type ComponentType, type FormEvent, type SVGProps } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth, type Role } from "../auth/authContext";
import {
  BellIcon,
  BookIcon,
  CalendarIcon,
  CapIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  DashboardIcon,
  GlobeIcon,
  KeyIcon,
  LogoutIcon,
  MegaphoneIcon,
  MenuIcon,
  SearchIcon,
  UsersIcon,
  WalletIcon,
} from "./icons";
import { mediaUrl } from "../siteContent/contentHelpers";
import { sitePage } from "../siteContent/pages/sitePage";
import { usePageContent } from "../siteContent/usePageContent";
import { canManageFees } from "./fees/feeOptions";
import Avatar from "./profile/Avatar";
import MaintenancePage from "./maintenance/MaintenancePage";
import { useMaintenance } from "./maintenance/maintenanceOptions";

// finance: shown to admins and to staff whose position is Bursar or Principal (see feeOptions.ts).
// superAdmin: shown only to the super admin.
// mailbox: shown to whoever may open the principal@ mailbox (user.canUseMailbox).
// mpesa: finance users who may use M-Pesa (user.canUseMpesa: the super admin only until it is live).
type MenuLink = { to: string; label: string; roles: Role[]; finance?: boolean; superAdmin?: boolean; mailbox?: boolean; mpesa?: boolean };
type MenuSection = { title: string; icon: ComponentType<SVGProps<SVGSVGElement>>; links: MenuLink[] };

const everyone: Role[] = ["admin", "staff", "student", "parent"];

// Add new portal pages here as modules are built: put each in the section it belongs to,
// or add a new section (e.g. "Students", "Academics", "Fees").
const menuSections: MenuSection[] = [
  {
    title: "Communication",
    icon: MegaphoneIcon,
    links: [
      { to: "/portal/announcements", label: "Announcements", roles: everyone },
      { to: "/portal/announcements/manage", label: "Manage Announcements", roles: ["admin", "staff"] },
      { to: "/portal/messages", label: "Website Messages", roles: ["admin"] },
      { to: "/portal/mailbox", label: "Principal's Email", roles: [], mailbox: true },
      { to: "/portal/email-log", label: "Email Log", roles: [], superAdmin: true },
    ],
  },
  {
    title: "Planner",
    icon: CalendarIcon,
    links: [
      { to: "/portal/calendar", label: "School Calendar", roles: everyone },
      { to: "/portal/todos", label: "My To-Do List", roles: everyone },
    ],
  },
  {
    title: "Students",
    icon: CapIcon,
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
    icon: BookIcon,
    links: [
      { to: "/portal/marks", label: "Enter Marks", roles: ["admin", "staff"] },
      { to: "/portal/marks-report", label: "Class Marks Report", roles: ["admin", "staff"] },
      { to: "/portal/report-remarks", label: "Report Remarks", roles: ["admin", "staff"] },
      { to: "/portal/report-emails", label: "Email Report Cards", roles: ["admin"] },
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
    icon: ClockIcon,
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
    title: "Fees",
    icon: WalletIcon,
    links: [
      { to: "/portal/fees", label: "Fee Balances", roles: [], finance: true },
      { to: "/portal/fees/payments", label: "Payments Received", roles: [], finance: true },
      { to: "/portal/fees/mpesa", label: "M-Pesa", roles: [], finance: true, mpesa: true },
      { to: "/portal/fees/billing", label: "Bill Students", roles: [], finance: true },
      { to: "/portal/fees/reminders", label: "Fee Reminders", roles: [], finance: true },
      { to: "/portal/fees/structures", label: "Fee Structures", roles: [], finance: true },
      { to: "/portal/my-fees", label: "Fees", roles: ["parent"] },
      { to: "/portal/my-fees", label: "My Fees", roles: ["student"] },
    ],
  },
  {
    title: "Website",
    icon: GlobeIcon,
    links: [
      { to: "/portal/site", label: "Website Pages", roles: ["admin"] },
      { to: "/portal/gallery", label: "Gallery", roles: ["admin"] },
      { to: "/portal/media", label: "Media Library", roles: ["admin"] },
    ],
  },
  {
    title: "User Management",
    icon: UsersIcon,
    links: [
      { to: "/portal/users", label: "Users", roles: ["admin"] },
      { to: "/portal/audit-log", label: "Audit Log", roles: [], superAdmin: true },
      { to: "/portal/maintenance", label: "Maintenance Mode", roles: [], superAdmin: true },
    ],
  },
  {
    title: "My Account",
    icon: KeyIcon,
    links: [
      { to: "/portal/profile", label: "My Profile", roles: everyone },
      { to: "/portal/change-password", label: "Change Password", roles: everyone },
    ],
  },
];


const roleNames: Record<Role, string> = {
  admin: "Administrator",
  staff: "Staff",
  student: "Student",
  parent: "Parent",
};

// The icons-only choice is remembered on this computer.
const COLLAPSED_KEY = "portal-menu-collapsed";
// Below this width the menu is a drawer instead (same as the 1024px rule in portal.scss).
const drawerQuery = "(max-width: 1024px)";

const PortalLayout = () => {
  const { user, logout } = useAuth();
  const site = usePageContent(sitePage); // the logo admins chose on Header & Footer
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Sections the user has opened or closed by clicking. Sections they haven't touched
  // are open only if they contain the page being viewed.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  // On phones and tablets the menu is a drawer that slides in.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // The search box in the top row finds portal pages (and, for staff, students).
  const [query, setQuery] = useState("");
  // Unread website messages, shown on the bell. Only admins can read them.
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Icons-only menu (computers only). `flyout` is the section whose pages are popped out.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const [isDrawer, setIsDrawer] = useState(() => window.matchMedia(drawerQuery).matches);
  const [flyout, setFlyout] = useState<string | null>(null);
  const menuRef = useRef<HTMLElement>(null);
  const iconsOnly = collapsed && !isDrawer;

  useEffect(() => {
    const media = window.matchMedia(drawerQuery);
    const onChange = () => setIsDrawer(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // A popped-out list closes on a click elsewhere or Escape.
  useEffect(() => {
    if (!flyout) return;
    const onClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setFlyout(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setFlyout(null);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [flyout]);

  // Maintenance mode: everyone but the super admin sees the maintenance page instead of the portal.
  const { status: maintenance } = useMaintenance();

  // Checked again on each page change, so the count drops after reading messages.
  useEffect(() => {
    if (user?.role !== "admin") return;
    api<{ unreadCount: number }>("/contact?unread=true")
      .then((data) => setUnreadMessages(data.unreadCount))
      .catch(() => setUnreadMessages(0));
  }, [user?.role, pathname]);

  if (!user) return null;
  if (maintenance?.on && !user.isSuperAdmin) return <MaintenancePage status={maintenance} />;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  // Only the links this user's role may see; drop sections that end up empty.
  const sections = menuSections
    .map((section) => ({
      ...section,
      links: section.links.filter((link) =>
        link.mailbox
          ? Boolean(user.canUseMailbox)
          : link.mpesa
            ? Boolean(user.canUseMpesa) && canManageFees(user)
            : link.superAdmin
              ? Boolean(user.isSuperAdmin)
              : link.finance
                ? canManageFees(user)
                : link.roles.includes(user.role),
      ),
    }))
    .filter((section) => section.links.length > 0);

  const isSectionOpen = (section: MenuSection) => {
    if (section.title in toggled) return toggled[section.title];
    return section.links.some((link) => link.to === pathname);
  };

  const toggleSection = (section: MenuSection) => {
    if (iconsOnly) {
      setFlyout(flyout === section.title ? null : section.title);
      return;
    }
    setToggled({ ...toggled, [section.title]: !isSectionOpen(section) });
  };

  const toggleCollapsed = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
    setCollapsed(!collapsed);
    setFlyout(null);
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    setFlyout(null);
  };

  // Search: menu pages whose name contains what was typed. Staff can also search students.
  const canSearchStudents = user.role === "admin" || user.role === "staff";
  const typed = query.trim().toLowerCase();
  const pageMatches = typed
    ? sections.flatMap((s) => s.links).filter((link) => link.label.toLowerCase().includes(typed)).slice(0, 6)
    : [];
  const searchResults = [
    ...pageMatches.map((link) => ({ to: link.to, label: link.label })),
    ...(canSearchStudents && typed
      ? [{ to: `/portal/students?search=${encodeURIComponent(query.trim())}`, label: `Search students for “${query.trim()}”` }]
      : []),
  ];

  const goTo = (to: string) => {
    setQuery("");
    navigate(to);
  };

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    if (searchResults.length > 0) goTo(searchResults[0].to);
  };

  const roleLabel = user.isSuperAdmin
    ? "Super admin"
    : user.role === "staff" && user.position
      ? user.position
      : roleNames[user.role];

  return (
    <div className="portal">
      <div className="portal__panel">
        {mobileMenuOpen && (
          <button type="button" className="portal__overlay" aria-label="Close menu" onClick={closeMobileMenu} />
        )}

        <nav
          ref={menuRef}
          className={`portal__menu${mobileMenuOpen ? " is-open" : ""}${iconsOnly ? " is-collapsed" : ""}`}
          aria-label="Portal menu"
        >
          <div className="portal__brand">
            <Link to="/" title="Go to the school website">
              {site && <img src={mediaUrl(site.logo)} alt="" />}
              <span>
                Petal Girls Senior School
                <small>School Portal</small>
              </span>
            </Link>
            <button type="button" className="portal__menu-close" aria-label="Close menu" onClick={closeMobileMenu}>
              <CloseIcon />
            </button>
          </div>

          {/* Computers only: shrink the menu to icons, or widen it again. Its own row, so it never squeezes the name. */}
          <div className="portal__collapse-row">
            <button
              type="button"
              className="portal__collapse"
              onClick={toggleCollapsed}
              aria-label={iconsOnly ? "Show the full menu" : "Shrink the menu to icons"}
              aria-expanded={!iconsOnly}
              title={iconsOnly ? "Show the full menu" : "Shrink the menu to icons"}
            >
              <MenuIcon />
            </button>
          </div>

          <div className="portal__menu-items">
            <NavLink
              to="/portal"
              end
              className="portal__menu-home"
              onClick={closeMobileMenu}
              title={iconsOnly ? "Dashboard" : undefined}
            >
              <DashboardIcon className="portal__menu-icon" />
              <span className="portal__menu-title">Dashboard</span>
            </NavLink>

            {sections.map((section) => {
              const open = iconsOnly ? flyout === section.title : isSectionOpen(section);
              const current = section.links.some((link) => link.to === pathname);
              const listId = `menu-${section.title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
              const Icon = section.icon;
              return (
                <div key={section.title} className="portal__menu-section">
                  <button
                    type="button"
                    className={`portal__menu-heading${current ? " is-current" : ""}`}
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggleSection(section)}
                    title={iconsOnly ? section.title : undefined}
                  >
                    <Icon className="portal__menu-icon" />
                    <span className="portal__menu-title">{section.title}</span>
                    <ChevronDownIcon className={`portal__menu-chevron${open ? " is-open" : ""}`} />
                  </button>
                  {open && (
                    <ul id={listId} className={iconsOnly ? "portal__menu-flyout" : undefined}>
                      {iconsOnly && <li className="portal__menu-flyout-title">{section.title}</li>}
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

          <button type="button" className="portal__logout" onClick={handleLogout} title={iconsOnly ? "Log out" : undefined}>
            <LogoutIcon className="portal__menu-icon" />
            <span className="portal__menu-title">Log out</span>
          </button>
        </nav>

        <div className="portal__main">
          <header className="portal__topbar">
            <button
              type="button"
              className="portal__icon-button portal__menu-toggle"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <MenuIcon />
            </button>

            <form className="portal__search" role="search" onSubmit={handleSearch}>
              <input
                type="search"
                placeholder={canSearchStudents ? "Search pages or students" : "Search pages"}
                aria-label="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              />
              <button type="submit" aria-label="Search">
                <SearchIcon />
              </button>
              {typed && (
                <ul className="portal__search-results">
                  {searchResults.length === 0 && <li className="portal-muted">No pages match.</li>}
                  {searchResults.map((result) => (
                    <li key={result.to + result.label}>
                      <button type="button" onClick={() => goTo(result.to)}>
                        {result.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </form>

            <div className="portal__topbar-right">
              <Link
                to={user.role === "admin" ? "/portal/messages" : "/portal/announcements"}
                className="portal__icon-button portal__bell"
                aria-label={
                  user.role === "admin"
                    ? `Website messages${unreadMessages > 0 ? `, ${unreadMessages} unread` : ""}`
                    : "Announcements"
                }
              >
                <BellIcon />
                {unreadMessages > 0 && <span className="portal__bell-dot">{unreadMessages > 9 ? "9+" : unreadMessages}</span>}
              </Link>

              <Link to="/portal/profile" className="portal__user" title="My Profile">
                <Avatar photo={user.photo} name={`${user.firstName} ${user.lastName}`} className="portal__avatar" />
                <span className="portal__user-name">
                  {user.firstName} {user.lastName}
                  <small>{roleLabel}</small>
                </span>
              </Link>
            </div>
          </header>

          {maintenance?.on && (
            <p className="maintenance-admin-bar" role="status">
              Maintenance mode is on: only you can use the portal; everyone else sees the maintenance page.{" "}
              <Link to="/portal/maintenance">Open it again</Link>
            </p>
          )}

          <main className="portal__content">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
};

export default PortalLayout;
