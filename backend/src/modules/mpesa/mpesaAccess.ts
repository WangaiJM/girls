// Who sees and uses M-Pesa in the portal. While MPESA_OPEN_TO_ALL is false (the default, until
// M-Pesa works with the school's own paybill) only the super admin does: parents and students get
// no "Pay with M-Pesa" box, and the bursar no prompts or M-Pesa page. Recording an M-Pesa payment
// by hand (with its code) is ordinary fees work and stays open to finance users.
import { env, mpesaMode } from "../../config/env.js";
import type { UserDoc } from "../users/user.model.js";

export function canUseMpesa(user: UserDoc | undefined) {
  if (!user || mpesaMode === "off") return false;
  if (env.MPESA_OPEN_TO_ALL === "true") return true;
  return user.role === "admin" && Boolean(user.isSuperAdmin);
}
