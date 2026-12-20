// The frame around every portal page: top bar, side menu (by role) and the page itself.
import "./portal.scss";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, type Role } from "../auth/authContext";

type MenuLink = { to: string; label: string; roles: Role[] };

// Add new portal pages here as modules are built.
const menuLinks: MenuLink[] = [
  { to: "/portal", label: "Dashboard", roles: ["admin", "staff", "student", "parent"] },
  { to: "/portal/announcements", label: "Announcements", roles: ["admin", "staff", "student", "parent"] },
  { to: "/portal/messages", label: "Website Messages", roles: ["admin"] },
  { to: "/portal/users", label: "Users", roles: ["admin"] },
  { to: "/portal/email-log", label: "Email Log", roles: ["admin"] },
  { to: "/portal/change-password", label: "Change Password", roles: ["admin", "staff", "student", "parent"] },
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

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const links = menuLinks.filter((link) => link.roles.includes(user.role));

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
        <nav className="portal__menu" aria-label="Portal menu">
          <ul>
            {links.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end={link.to === "/portal"}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <main className="portal__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default PortalLayout;
