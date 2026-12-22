// Writes the audit log. auditTrail() records every successful change made by a logged-in user;
// logins are recorded by the login route with auditEvent().
import type { NextFunction, Request, Response } from "express";
import type { UserDoc } from "../users/user.model.js";
import { AuditLog } from "./auditLog.model.js";

const CHANGE_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

// Not recorded: personal to-dos (private to their owner), logins (recorded with more detail by the
// login route), and previews that change nothing.
const SKIPPED = [/^\/api\/todos/, /^\/api\/auth\/(login|logout)$/, /^\/api\/promotion\/preview$/];

const HIDDEN_KEY = /password|secret|token|passkey/i;
const MAX_TEXT = 300;
const MAX_ITEMS = 20;
const MAX_DETAILS_CHARS = 4000;
const ID_PATTERN = /\b[0-9a-f]{24}\b/g;

// A copy of the request body that is safe and small enough to keep.
export function cleanDetails(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (Buffer.isBuffer(value)) return `(file, ${value.length} bytes)`;
  if (typeof value === "string") return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
  if (typeof value !== "object") return value;
  if (depth >= 4) return "…";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ITEMS).map((item) => cleanDetails(item, depth + 1));
    if (value.length > MAX_ITEMS) items.push(`…and ${value.length - MAX_ITEMS} more`);
    return items;
  }
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = HIDDEN_KEY.test(key) ? "(hidden)" : cleanDetails(item, depth + 1);
  }
  return out;
}

function detailsFor(body: unknown) {
  if (body === undefined || (typeof body === "object" && body !== null && Object.keys(body).length === 0 && !Buffer.isBuffer(body))) {
    return undefined;
  }
  const details = cleanDetails(body);
  // A very big body (e.g. a whole page of marks or a CSV import) is cut down to its field names.
  if (JSON.stringify(details).length > MAX_DETAILS_CHARS) {
    const keys = typeof body === "object" && body !== null && !Buffer.isBuffer(body) ? Object.keys(body) : [];
    return { note: "Too long to keep in full", fields: keys };
  }
  return details;
}

// "::ffff:1.2.3.4" is how Node writes an ordinary IPv4 address; keep just the address.
function plainIp(ip: string | undefined) {
  return ip?.replace(/^::ffff:/, "");
}

function actorFields(user: UserDoc | undefined | null) {
  if (!user) return {};
  return { actor: user._id, actorName: `${user.firstName} ${user.lastName}`, actorRole: user.role };
}

// Writing the log must never break or slow down the request itself.
function save(row: Record<string, unknown>) {
  AuditLog.create(row).catch((err) => console.error("Could not write the audit log:", err));
}

export function auditTrail(req: Request, res: Response, next: NextFunction) {
  if (!CHANGE_METHODS.includes(req.method)) return next();

  res.on("finish", () => {
    const user = req.user;
    if (!user || res.statusCode >= 400) return; // visitors and failed requests are not recorded
    const path = req.originalUrl.split("?")[0];
    if (SKIPPED.some((pattern) => pattern.test(path))) return;
    const body = req.body as Record<string, unknown> | undefined;
    if (body && typeof body === "object" && body.dryRun === true) return; // an import preview

    const ids = path.match(ID_PATTERN);
    save({
      ...actorFields(user),
      action: `${req.method} ${path.replace(ID_PATTERN, ":id")}`,
      area: path.split("/")[2] ?? "other",
      path,
      targetId: ids?.[0],
      label: typeof res.locals.auditLabel === "string" ? res.locals.auditLabel : undefined,
      details: detailsFor(req.body),
      ip: plainIp(req.ip),
    });
  });
  next();
}

// For events that auditTrail can't see: logins, and server scripts.
export function auditEvent(event: {
  action: string;
  area: string;
  user?: UserDoc | null;
  label?: string;
  details?: unknown;
  ip?: string;
}) {
  save({
    ...actorFields(event.user),
    action: event.action,
    area: event.area,
    label: event.label,
    details: event.details === undefined ? undefined : cleanDetails(event.details),
    ip: plainIp(event.ip),
  });
}
