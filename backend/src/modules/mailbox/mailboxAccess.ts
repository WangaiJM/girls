// Who may use the Principal's Email page: the person who logs in with the mailbox's own address
// (so a new principal gets it with the address) and the super admin. Only when the mailbox is set up.
import { env } from "../../config/env.js";
import type { UserDoc } from "../users/user.model.js";

export const mailboxAddress = env.PRINCIPAL_MAIL_USER.trim().toLowerCase();
export const mailboxHost = env.PRINCIPAL_MAIL_HOST || env.IMAP_HOST || env.SMTP_HOST;
export const mailboxConfigured = Boolean(mailboxAddress && env.PRINCIPAL_MAIL_PASS && mailboxHost);

export function canUseMailbox(user: UserDoc | undefined) {
  if (!user || !mailboxConfigured) return false;
  if (user.role === "admin" && user.isSuperAdmin) return true;
  return (user.email ?? "").trim().toLowerCase() === mailboxAddress;
}
