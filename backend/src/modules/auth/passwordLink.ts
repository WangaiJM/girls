// Emailed links to choose a password: "Forgot your password?" on the login page, and the
// welcome email for a new account (instead of a temporary password handed over by hand).
//
// The link carries a random token; only its sha256 is stored, with an expiry. Using the link once
// clears it. The Email Log keeps a copy of the email, but by then the link is used or expired.
import { createHash, randomBytes } from "node:crypto";
import { sendEmail } from "../../services/mailer.js";
import { User, type UserDoc } from "../users/user.model.js";

export const RESET_HOURS = 1;
export const WELCOME_HOURS = 72;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Makes a new link for this user (any older link stops working) and emails it.
export async function emailPasswordLink(user: UserDoc, kind: "reset" | "welcome") {
  const token = randomBytes(32).toString("hex");
  const hours = kind === "reset" ? RESET_HOURS : WELCOME_HOURS;
  await User.updateOne(
    { _id: user._id },
    { resetTokenHash: hashToken(token), resetTokenExpires: new Date(Date.now() + hours * 3600 * 1000), resetLinkSentAt: new Date() },
  );
  const button = { label: kind === "reset" ? "Choose a new password" : "Set your password", path: `/reset-password?token=${token}` };
  const loginName = user.email ?? user.admissionNo ?? "";

  await sendEmail({
    to: user.email!,
    category: kind === "reset" ? "password-reset" : "account-welcome",
    subject: kind === "reset" ? "Choose a new portal password" : "Your Petal Girls Senior School portal account",
    content:
      kind === "reset"
        ? {
            greeting: `Dear ${user.firstName},`,
            paragraphs: [
              "Someone asked to reset the password of your school portal account. Use the button below to choose a new one.",
              `The link works once, for the next ${RESET_HOURS} hour. If you didn't ask for this, ignore this email: your password stays the same.`,
            ],
            button,
          }
        : {
            greeting: `Dear ${user.firstName},`,
            paragraphs: [
              "An account has been made for you on the Petal Girls Senior School portal.",
              [["Log in with", loginName]],
              `Use the button below to choose your password. The link works once, for the next ${WELCOME_HOURS / 24} days. ` +
                "If it runs out, use \"Forgot your password?\" on the login page.",
            ],
            button,
          },
  });
}
