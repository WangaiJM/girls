// requireAuth: only logged-in users may continue.
// requireRole("admin", "staff"): only users with one of these roles may continue.
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User, type Role, type UserDoc } from "../modules/users/user.model.js";
import { ApiError } from "../utils/ApiError.js";

export const AUTH_COOKIE = "petal_token";

// Lets every route use req.user after requireAuth has run.
declare global {
  namespace Express {
    interface Request {
      user?: UserDoc;
    }
  }
}

type TokenPayload = { userId: string };

export function createToken(userId: string) {
  return jwt.sign({ userId } satisfies TokenPayload, env.JWT_SECRET, { expiresIn: "7d" });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) throw new ApiError(401, "Please log in.");

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
  } catch {
    throw new ApiError(401, "Your session has expired. Please log in again.");
  }

  // Look the user up every time, so a deactivated account is locked out at once.
  const user = await User.findById(payload.userId);
  if (!user || !user.isActive) throw new ApiError(401, "Your account is not active.");

  req.user = user;
  next();
}

// The logged-in user, or null for a visitor (or an expired or inactive login). For routes that
// anyone may use but that show more to people who are logged in.
export async function optionalUser(req: Request): Promise<UserDoc | null> {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    const user = await User.findById(payload.userId);
    return user && user.isActive ? user : null;
  } catch {
    return null;
  }
}

// Staff positions (set on the Users page) that may manage fees, besides admins.
// Matched ignoring capitals; keep in step with the frontend's feeOptions.ts.
export const FINANCE_POSITIONS = ["bursar", "principal"];

export function isFinanceUser(user: UserDoc) {
  if (user.role === "admin") return true;
  return user.role === "staff" && FINANCE_POSITIONS.includes((user.position ?? "").trim().toLowerCase());
}

// Only admins and finance staff (bursar, principal) may continue.
export function requireFinance(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new ApiError(401, "Please log in.");
  if (!isFinanceUser(req.user)) throw new ApiError(403, "Only the bursar, the principal and admins can manage fees.");
  next();
}

// Who may write the principal's remark on report cards: admins (the principal's own account
// may be an admin) and staff whose position is Principal.
export function isPrincipal(user: UserDoc) {
  if (user.role === "admin") return true;
  return user.role === "staff" && (user.position ?? "").trim().toLowerCase() === "principal";
}

// The super admin is an admin with isSuperAdmin set (see user.model.ts).
export function isSuperAdmin(user: UserDoc | undefined) {
  return Boolean(user && user.role === "admin" && user.isSuperAdmin);
}

// Only the super admin may continue.
export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new ApiError(401, "Please log in.");
  if (!isSuperAdmin(req.user)) throw new ApiError(403, "Only the super admin can do this.");
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new ApiError(401, "Please log in.");
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have permission to do this.");
    }
    next();
  };
}
