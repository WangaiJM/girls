// To everyone else the super admin doesn't exist, so their name is left out of what others see:
// who posted, edited, recorded or sent something. The Audit Log (super admin only) keeps it all.
import { isSuperAdmin } from "../../middleware/auth.js";
import { User, type UserDoc } from "./user.model.js";

// For .populate(): looks up the person's name, or gives null when the viewer may not know them.
export function personFor(viewer: UserDoc | undefined, path: string) {
  return {
    path,
    select: "firstName lastName",
    match: (isSuperAdmin(viewer) ? {} : { isSuperAdmin: { $ne: true } }) as Record<string, unknown>,
  };
}

export type ShowName = (name?: string | null) => string | undefined;

// For names saved as text on a record (e.g. "recorded by" on a payment).
export async function namesFor(viewer: UserDoc | undefined): Promise<ShowName> {
  if (isSuperAdmin(viewer)) return (name) => name ?? undefined;
  const hidden = await User.find({ isSuperAdmin: true } as Record<string, unknown>).select("firstName lastName").lean();
  const names = new Set(hidden.map((u) => `${u.firstName} ${u.lastName}`));
  return (name) => (name && !names.has(name) ? name : undefined);
}
