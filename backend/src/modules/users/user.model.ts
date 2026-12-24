import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { canUseMailbox } from "../mailbox/mailboxAccess.js";
import { canUseMpesa } from "../mpesa/mpesaAccess.js";

export const ROLES = ["admin", "staff", "student", "parent"] as const;
export type Role = (typeof ROLES)[number];

const userSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },

    // Staff and parents log in with email. Students may log in with admission number instead.
    email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    admissionNo: { type: String, trim: true, uppercase: true, unique: true, sparse: true },

    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },

    role: { type: String, enum: ROLES, required: true },
    // The super admin (the school's developer) is an admin who alone manages admin accounts and
    // system settings. Set only by the server script `npm run superadmin`, never from the portal.
    isSuperAdmin: { type: Boolean, default: false },
    // Only for staff, e.g. "Teacher", "Bursar", "Principal". Used later for finer access.
    position: { type: String, trim: true },

    isActive: { type: Boolean, default: true },
    // Set when an admin creates or resets the account, so the user picks their own password.
    mustChangePassword: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    // Set by the bounce check when an email to this address could not be delivered.
    // Cleared when an admin changes the address.
    emailBouncedAt: { type: Date },
    emailBounceReason: { type: String },
    // Passport photo (a ProfilePhoto). For a student login it is the same photo as on her school record.
    photo: { type: Schema.Types.ObjectId, ref: "ProfilePhoto" },
    // An emailed "choose your password" link (forgot password, or a new account). Only the
    // sha256 of the link's token is kept, so the database alone can't be used to reset a password.
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    resetLinkSentAt: { type: Date, select: false },
    // The secret in this user's calendar feed link (School Calendar → Add to my calendar).
    // Kept as it is (not hashed) so the user can see their link again; it only shows calendar
    // events they can already see, and can be reset at any time.
    calendarToken: { type: String, select: false, index: { unique: true, sparse: true } },
  },
  { timestamps: true },
);

export type UserFields = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserFields>;

export const User = model("User", userSchema);

// The user data that is safe to send to the browser (never the password hash).
export function publicUser(user: UserDoc) {
  return {
    id: user.id as string,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    admissionNo: user.admissionNo,
    phone: user.phone,
    role: user.role,
    isSuperAdmin: user.isSuperAdmin || undefined,
    canUseMailbox: canUseMailbox(user) || undefined, // the Principal's Email page
    canUseMpesa: canUseMpesa(user) || undefined, // M-Pesa prompts and the M-Pesa page
    position: user.position,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
    emailBouncedAt: user.emailBouncedAt,
    emailBounceReason: user.emailBounceReason,
    photo: user.photo ? String(user.photo) : undefined,
    createdAt: user.createdAt,
  };
}
