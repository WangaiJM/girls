import { createContext, useContext } from "react";

export type Role = "admin" | "staff" | "student" | "parent";

export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  admissionNo?: string;
  phone?: string;
  role: Role;
  isSuperAdmin?: boolean; // the school's developer: manages admin accounts and system settings
  canUseMailbox?: boolean; // may open the Principal's Email page (principal@ login or super admin)
  canUseMpesa?: boolean; // M-Pesa prompts and the M-Pesa page (super admin only until M-Pesa is live)
  position?: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  // Set when an email to this address bounced (admins see it on the Users page).
  emailBouncedAt?: string;
  emailBounceReason?: string;
  photo?: string; // passport photo id (see portal/profile)
  createdAt: string;
};

export type AuthState = {
  user: User | null;
  loading: boolean; // true while we check if the visitor is already logged in
  login: (login: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>");
  return auth;
}
