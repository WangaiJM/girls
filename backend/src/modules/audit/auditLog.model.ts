// One row per change made in the portal (and per login), for the super admin's Audit Log.
// Rows are never edited or deleted through the API.
import { Schema, model } from "mongoose";

const auditLogSchema = new Schema(
  {
    at: { type: Date, default: Date.now, index: true },
    // Empty for a failed login with an unknown name, or for a server script.
    actor: { type: Schema.Types.ObjectId, ref: "User" },
    // Copied in, so the row still reads right after the account is renamed or deleted.
    actorName: { type: String },
    actorRole: { type: String },
    // e.g. "PATCH /api/users/:id", or "login" / "login-failed" / "script"
    action: { type: String, required: true },
    area: { type: String, required: true }, // e.g. "users", "fees", "auth"
    path: { type: String }, // the address as requested, with the real ids
    targetId: { type: String }, // the first id in the address, if any
    label: { type: String }, // a readable name for what was changed, when the route gives one
    details: { type: Schema.Types.Mixed }, // what was sent, with passwords hidden and long parts cut
    ip: { type: String },
  },
  { collection: "auditlogs", versionKey: false },
);

auditLogSchema.index({ area: 1, at: -1 });
auditLogSchema.index({ actor: 1, at: -1 });

export const AuditLog = model("AuditLog", auditLogSchema);
