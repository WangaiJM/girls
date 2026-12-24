// Wrap portal pages with this so only logged-in users (optionally with certain roles) can see them.
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth, type Role } from "../auth/authContext";
import { canManageFees } from "./fees/feeOptions";

type Props = {
  children: ReactNode;
  roles?: Role[]; // leave out to allow any logged-in user
  finance?: boolean; // only admins and finance staff (bursar, principal)
  superAdmin?: boolean; // only the super admin
  mailbox?: boolean; // only those who may open the principal@ mailbox
  mpesa?: boolean; // only those who may use M-Pesa (the super admin until it is live)
};

const ProtectedRoute = ({ children, roles, finance, superAdmin, mailbox, mpesa }: Props) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="portal-loading">Loading…</p>;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // New accounts and reset passwords must pick their own password first.
  if (user.mustChangePassword && location.pathname !== "/portal/change-password") {
    return <Navigate to="/portal/change-password" replace />;
  }

  if (
    (roles && !roles.includes(user.role)) ||
    (finance && !canManageFees(user)) ||
    (superAdmin && !user.isSuperAdmin) ||
    (mailbox && !user.canUseMailbox) ||
    (mpesa && !user.canUseMpesa)
  ) {
    return (
      <div className="portal-card">
        <h2>Not allowed</h2>
        <p>You do not have permission to view this page.</p>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
