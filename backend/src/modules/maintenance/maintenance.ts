// Maintenance mode: the super admin closes the portal for everyone else while work is done
// (e.g. importing data or checking an update). The public website stays open.
// While it is on:
// - the super admin uses the portal as normal;
// - everyone else's portal requests get 503 { maintenance: true }, and they can't log in;
// - the public website's own requests (pages, news, events, gallery, pictures), M-Pesa
//   callbacks and calendar feeds still work; the contact form says to try later.
import type { NextFunction, Request, Response } from "express";
import { Schema, model } from "mongoose";
import { optionalUser } from "../../middleware/auth.js";

// One document, found by its key.
const maintenanceSchema = new Schema(
  {
    key: { type: String, default: "maintenance", unique: true },
    on: { type: Boolean, default: false },
    message: { type: String, trim: true },
    until: { type: String }, // "2027-01-04T18:00", Kenyan time, optional
    changedBy: { type: Schema.Types.ObjectId, ref: "User" },
    changedAt: { type: Date },
  },
  { timestamps: true },
);

export const Maintenance = model("Maintenance", maintenanceSchema, "maintenance");

export type MaintenanceState = { on: boolean; message: string; until?: string; changedAt?: Date };

export const DEFAULT_MESSAGE =
  "We are making improvements to the school portal. Please try again later. The school website is open as usual.";

// Every request checks the state, so it is kept in memory and re-read every 10 seconds
// (in case another copy of the server changed it).
let cached: { state: MaintenanceState; readAt: number } | null = null;

export async function getMaintenance(): Promise<MaintenanceState> {
  if (cached && Date.now() - cached.readAt < 10_000) return cached.state;
  const doc = await Maintenance.findOne({ key: "maintenance" }).lean().catch(() => null);
  const state: MaintenanceState = {
    on: Boolean(doc?.on),
    message: doc?.message || DEFAULT_MESSAGE,
    until: doc?.until || undefined,
    changedAt: doc?.changedAt ?? undefined,
  };
  cached = { state, readAt: Date.now() };
  return state;
}

export async function setMaintenance(data: { on: boolean; message: string; until?: string }, userId: unknown) {
  await Maintenance.updateOne(
    { key: "maintenance" },
    { on: data.on, message: data.message, until: data.until || undefined, changedBy: userId, changedAt: new Date() },
    { upsert: true },
  );
  cached = null;
  return getMaintenance();
}

// Requests that keep working during maintenance. Only reading, apart from the M-Pesa callbacks
// and logging in and out (the login route itself lets only the super admin in).
const OPEN_ALWAYS = [/^\/api\/health$/, /^\/api\/maintenance$/, /^\/api\/payhooks\//, /^\/api\/auth\/(login|logout)$/];
const OPEN_FOR_READING = [
  /^\/api\/auth\/me$/, // so the site knows who is logged in and can show the right page
  /^\/api\/site\//,
  /^\/api\/media\//,
  /^\/api\/gallery\/(albums|photos)(\/|$)/,
  /^\/api\/announcements\/(public|files\/)/,
  /^\/api\/events\/(public|feed\/)/,
];

export async function maintenanceGate(req: Request, res: Response, next: NextFunction) {
  const state = await getMaintenance();
  if (!state.on) return next();

  const path = req.path;
  if (OPEN_ALWAYS.some((p) => p.test(path))) return next();
  if (req.method === "GET" && OPEN_FOR_READING.some((p) => p.test(path))) return next();

  const user = await optionalUser(req);
  if (user?.isSuperAdmin) return next();

  // The website's contact form is the one public form that is closed: say so in its own words.
  const error = path.startsWith("/api/contact")
    ? "Messages can't be sent while the school system is being updated. Please try again later, or call the school office."
    : closedMessage(state);
  res.status(503).json({ error, maintenance: true });
}

// "The school portal is closed for maintenance until Mon 4 Jan, 6:00 pm."
export function closedMessage(state: MaintenanceState) {
  return `The school portal is closed for maintenance${state.until ? ` until ${kenyanTime(state.until)}` : ""}. Please try again later.`;
}

function kenyanTime(value: string) {
  const date = new Date(`${value}:00+03:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
