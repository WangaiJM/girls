// Login, logout, "who am I" and change password.
import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { isProduction } from "../../config/env.js";
import { AUTH_COOKIE, createToken, requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { auditEvent } from "../audit/audit.js";
import { User, publicUser } from "../users/user.model.js";

const router = Router();

// At most 10 login attempts per 15 minutes from one address.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many login attempts. Please wait 15 minutes and try again." },
});

const loginSchema = z.object({
  // Email address, or a student's admission number
  login: z.string().trim().min(1, "Enter your email or admission number"),
  password: z.string().min(1, "Enter your password"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

function setAuthCookie(res: Response, userId: string) {
  res.cookie(AUTH_COOKIE, createToken(userId), {
    httpOnly: true, // JavaScript in the browser cannot read it
    secure: isProduction, // HTTPS only on the live site
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, same as the token
  });
}

router.post("/login", loginLimiter, async (req, res) => {
  const { login, password } = loginSchema.parse(req.body);

  const user = await User.findOne({
    $or: [{ email: login.toLowerCase() }, { admissionNo: login.toUpperCase() }],
  }).select("+passwordHash");

  // Same message for "no such user" and "wrong password", so accounts can't be guessed.
  const passwordOk = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !passwordOk) {
    auditEvent({ action: "login-failed", area: "auth", user, details: { login }, ip: req.ip });
    throw new ApiError(401, "Incorrect login details.");
  }
  if (!user.isActive) {
    auditEvent({ action: "login-failed", area: "auth", user, details: { login, reason: "deactivated" }, ip: req.ip });
    throw new ApiError(403, "Your account has been deactivated. Contact the school office.");
  }

  user.lastLoginAt = new Date();
  await user.save();

  auditEvent({ action: "login", area: "auth", user, details: { login }, ip: req.ip });
  setAuthCookie(res, user.id);
  res.json({ user: publicUser(user) });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE);
  res.json({ message: "Logged out." });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user!) });
});

router.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

  const user = await User.findById(req.user!.id).select("+passwordHash");
  if (!user) throw new ApiError(404, "User not found.");

  const passwordOk = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!passwordOk) throw new ApiError(400, "Your current password is incorrect.");

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.mustChangePassword = false;
  await user.save();

  res.json({ user: publicUser(user) });
});

export default router;
