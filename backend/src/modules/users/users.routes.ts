// Admin-only management of user accounts: list, view, create, edit, reset password, delete.
import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { isSuperAdmin, requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { SchoolClass } from "../classes/schoolClass.model.js";
import { deletePhotoIfUnused } from "../profile/profilePhoto.model.js";
import { Student } from "../students/student.model.js";
import { TeachingAssignment } from "../subjects/teachingAssignment.model.js";
import { Todo } from "../todos/todo.model.js";
import { emailPasswordLink } from "../auth/passwordLink.js";
import { ROLES, User, publicUser, type UserDoc } from "./user.model.js";

const router = Router();

// Every route in this file needs a logged-in admin.
router.use(requireAuth, requireRole("admin"));

const createUserSchema = z
  .object({
    firstName: z.string().trim().min(2, "First name must be at least 2 characters"),
    lastName: z.string().trim().min(2, "Last name must be at least 2 characters"),
    email: z.email("Enter a valid email address").optional().or(z.literal("")),
    admissionNo: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    role: z.enum(ROLES),
    position: z.string().trim().optional(),
    // Either a temporary password to hand over, or sendLink: email them a link to choose their own.
    password: z.string().optional(),
    sendLink: z.boolean().optional(),
  })
  .refine((data) => (data.sendLink ? Boolean(data.email) : (data.password ?? "").length >= 8), {
    message: "Temporary password must be at least 8 characters (or email them a link, which needs an email address)",
    path: ["password"],
  })
  .refine((data) => data.role === "student" || data.email, {
    message: "Email is required for staff, parents and admins",
    path: ["email"],
  })
  .refine((data) => data.role !== "student" || data.admissionNo || data.email, {
    message: "Students need an admission number or an email",
    path: ["admissionNo"],
  });

const updateUserSchema = z.object({
  firstName: z.string().trim().min(2, "First name must be at least 2 characters").optional(),
  lastName: z.string().trim().min(2, "Last name must be at least 2 characters").optional(),
  // "" means "remove it"
  email: z.email("Enter a valid email address").optional().or(z.literal("")),
  admissionNo: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  role: z.enum(ROLES).optional(),
  position: z.string().trim().optional(),
  isActive: z.boolean().optional(),
  // The admin has checked the address is right (e.g. the mailbox was only full): clear the bounce warning.
  clearEmailBounce: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, "Temporary password must be at least 8 characters"),
});

// The super admin's account is hidden from other admins, so for them it is "not found".
async function findUserOr404(id: string, actor: UserDoc) {
  const user = await User.findById(id).catch(() => null);
  if (!user || (user.isSuperAdmin && !isSuperAdmin(actor))) throw new ApiError(404, "User not found.");
  return user;
}

// Admin accounts are managed by the super admin only. Other admins can see them, and can still
// edit their own name, email and phone; nobody can change the super admin's account from the portal
// (only the server script can).
function checkCanManage(actor: UserDoc, target: UserDoc) {
  if (target.id === actor.id) return;
  if (target.isSuperAdmin) throw new ApiError(403, "The author's account can only be changed by the author.");
  if (target.role === "admin" && !isSuperAdmin(actor)) {
    throw new ApiError(403, "You can't change another admin's account.");
  }
}

function fullName(user: UserDoc) {
  return `${user.firstName} ${user.lastName}`;
}

// GET /api/users?role=staff&search=jane
router.get("/", async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (!isSuperAdmin(req.user)) filter.isSuperAdmin = { $ne: true }; // hidden from other admins

  const role = req.query.role;
  if (typeof role === "string" && ROLES.includes(role as (typeof ROLES)[number])) {
    filter.role = role;
  }

  const search = req.query.search;
  if (typeof search === "string" && search.trim()) {
    // Escape special characters so the search text is matched literally.
    const pattern = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { firstName: pattern },
      { lastName: pattern },
      { email: pattern },
      { admissionNo: pattern },
    ];
  }

  const users = await User.find(filter).sort({ role: 1, lastName: 1, firstName: 1 });
  res.json({ users: users.map(publicUser) });
});

router.get("/:id", async (req, res) => {
  const user = await findUserOr404(req.params.id, req.user!);
  res.json({ user: publicUser(user) });
});

router.post("/", async (req, res) => {
  const data = createUserSchema.parse(req.body);
  if (data.role === "admin" && !isSuperAdmin(req.user)) {
    throw new ApiError(403, "You can't create admin accounts.");
  }

  const user = await User.create({
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email || undefined,
    admissionNo: data.admissionNo || undefined,
    phone: data.phone,
    role: data.role,
    position: data.role === "staff" ? data.position : undefined,
    // With a link, the account gets a random password nobody knows until they choose their own.
    passwordHash: await bcrypt.hash(data.sendLink ? randomBytes(24).toString("hex") : data.password!, 10),
    mustChangePassword: !data.sendLink,
  });
  if (data.sendLink) await emailPasswordLink(user, "welcome");

  res.locals.auditLabel = fullName(user);
  res.status(201).json({ user: publicUser(user), linkSent: Boolean(data.sendLink) });
});

router.patch("/:id", async (req, res) => {
  const data = updateUserSchema.parse(req.body);
  const user = await findUserOr404(req.params.id, req.user!);

  checkCanManage(req.user!, user);
  if (data.role === "admin" && user.role !== "admin" && !isSuperAdmin(req.user)) {
    throw new ApiError(403, "You can't make someone an admin.");
  }
  res.locals.auditLabel = fullName(user);

  // Stop an admin from locking themselves out by accident.
  const isSelf = user.id === req.user!.id;
  if (isSelf && (data.isActive === false || (data.role && data.role !== "admin"))) {
    throw new ApiError(400, "You cannot deactivate your own account or remove your own admin role.");
  }

  // Copy over only the fields that were sent. An empty email, admission number,
  // phone or position removes it (email and admission number must be unique, so no blanks).
  if (data.firstName !== undefined) user.firstName = data.firstName;
  if (data.lastName !== undefined) user.lastName = data.lastName;
  if (data.role !== undefined) user.role = data.role;
  if (data.isActive !== undefined) user.isActive = data.isActive;
  if (data.email !== undefined) {
    const email = data.email.toLowerCase() || undefined;
    // A new address hasn't bounced, so the warning about the old one goes.
    if (email !== user.email) data.clearEmailBounce = true;
    user.email = email;
  }
  if (data.clearEmailBounce) {
    user.set("emailBouncedAt", undefined);
    user.set("emailBounceReason", undefined);
  }
  if (data.admissionNo !== undefined) user.admissionNo = data.admissionNo || undefined;
  if (data.phone !== undefined) user.phone = data.phone || undefined;
  if (data.position !== undefined) user.position = data.position || undefined;

  // Only staff have a position.
  if (user.role !== "staff") user.position = undefined;

  // Check the account can still log in after the change.
  if (user.role !== "student" && !user.email) {
    throw new ApiError(400, "Email is required for staff, parents and admins.");
  }
  if (user.role === "student" && !user.email && !user.admissionNo) {
    throw new ApiError(400, "Students need an admission number or an email.");
  }

  await user.save();
  res.json({ user: publicUser(user) });
});

router.post("/:id/reset-password", async (req, res) => {
  const { password } = resetPasswordSchema.parse(req.body);
  const user = await findUserOr404(req.params.id, req.user!);
  checkCanManage(req.user!, user);
  res.locals.auditLabel = fullName(user);

  user.passwordHash = await bcrypt.hash(password, 10);
  user.mustChangePassword = true;
  await user.save();

  res.json({ message: "Password reset. The user must choose a new password at next login." });
});

// POST /api/users/:id/password-link — email them a link to choose a password: a welcome email
// if they have never logged in, otherwise a reset link.
router.post("/:id/password-link", async (req, res) => {
  const user = await findUserOr404(req.params.id, req.user!);
  checkCanManage(req.user!, user);
  if (!user.email) throw new ApiError(400, "This account has no email address. Set a temporary password with Reset password instead.");
  if (!user.isActive) throw new ApiError(400, "This account is switched off. Switch it on first.");
  res.locals.auditLabel = fullName(user);
  await emailPasswordLink(user, user.lastLoginAt ? "reset" : "welcome");
  res.json({ message: `A link to choose a password was emailed to ${user.email}.` });
});

router.delete("/:id", async (req, res) => {
  const user = await findUserOr404(req.params.id, req.user!);
  if (user.id === req.user!.id) throw new ApiError(400, "You cannot delete your own account.");
  checkCanManage(req.user!, user);
  res.locals.auditLabel = fullName(user);

  await user.deleteOne();

  // Remove links to the deleted account, so no record points at a missing user.
  await Student.updateMany({ user: user._id }, { $unset: { user: 1 } });
  await Student.updateMany({ parents: user._id }, { $pull: { parents: user._id } });
  await SchoolClass.updateMany({ classTeacher: user._id }, { $unset: { classTeacher: 1 } });
  await TeachingAssignment.deleteMany({ teacher: user._id });
  await Todo.deleteMany({ user: user._id }); // private, so no one else needs them
  // Their calendar events stay, since others rely on them; admins can still edit them.
  await deletePhotoIfUnused(user.photo); // a student's photo stays on her record

  res.json({ message: "User deleted." });
});

export default router;
