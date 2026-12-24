// Login, logout, "who am I", change password, and forgot password (an emailed link).
import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { isProduction } from "../../config/env.js";
import { AUTH_COOKIE, createToken, requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { auditEvent } from "../audit/audit.js";
import { closedMessage, getMaintenance } from "../maintenance/maintenance.js";
import { User, publicUser } from "../users/user.model.js";
import { emailPasswordLink, hashToken } from "./passwordLink.js";

const router = Router();

// At most 10 login attempts per 15 minutes from one address.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many login attempts. Please wait 15 minutes and try again." },
});

// At most 5 "forgot password" requests an hour from one address, so it can't be used to flood inboxes.
const forgotLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: "Too many requests. Please wait an hour and try again, or contact the school office." },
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
  // Maintenance mode: only the super admin may log in.
  const maintenance = await getMaintenance();
  if (maintenance.on && !user.isSuperAdmin) throw new ApiError(503, closedMessage(maintenance));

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

// POST /api/auth/forgot-password { login } — email or admission number.
// Always gives the same answer, so it can't be used to find out which accounts exist.
const FORGOT_REPLY = "If that account has an email address, a link to choose a new password is on its way. Check your inbox (and spam).";
const LINK_AGAIN_AFTER = 5 * 60 * 1000; // a second link for the same account only after 5 minutes

router.post("/forgot-password", forgotLimiter, async (req, res) => {
  const { login } = z.object({ login: z.string().trim().min(1, "Enter your email or admission number") }).parse(req.body);
  const user = await User.findOne({
    $or: [{ email: login.toLowerCase() }, { admissionNo: login.toUpperCase() }],
  }).select("+resetLinkSentAt");

  // The super admin resets with the server script instead, so the school's top account can't be
  // taken over through its mailbox alone.
  const canSend = user && user.isActive && user.email && !user.isSuperAdmin;
  const tooSoon = user?.resetLinkSentAt && Date.now() - user.resetLinkSentAt.getTime() < LINK_AGAIN_AFTER;
  if (canSend && !tooSoon) {
    await emailPasswordLink(user, "reset");
    auditEvent({ action: "password-link", area: "auth", user, details: { login }, ip: req.ip });
  }
  res.json({ message: FORGOT_REPLY });
});

// POST /api/auth/reset-password { token, newPassword } — from the emailed link.
router.post("/reset-password", async (req, res) => {
  const { token, newPassword } = z
    .object({
      token: z.string().min(1, "This link is incomplete. Open it again from the email."),
      newPassword: z.string().min(8, "New password must be at least 8 characters"),
    })
    .parse(req.body);

  const user = await User.findOne({ resetTokenHash: hashToken(token), resetTokenExpires: { $gt: new Date() }, isActive: true });
  if (!user) {
    throw new ApiError(400, "This link has expired or was already used. Ask for a new one with \"Forgot your password?\" on the login page.");
  }
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.mustChangePassword = false;
  user.set("resetTokenHash", undefined);
  user.set("resetTokenExpires", undefined);
  await user.save();

  auditEvent({ action: "password-reset", area: "auth", user, ip: req.ip });
  res.json({ message: "Your new password is saved. You can log in with it now." });
});

export default router;
