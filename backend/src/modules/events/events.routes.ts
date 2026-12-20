// The school calendar. Admins and staff add events (staff change only their own).
// Staff and admins see every event; students and parents see their role's and public ones.
// Public upcoming events also show on the website's Home page.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { AUDIENCES } from "../announcements/announcement.model.js";
import { todayInKenya } from "../attendance/attendance.model.js";
import type { UserDoc } from "../users/user.model.js";
import { EVENT_CATEGORIES, SchoolEvent } from "./event.model.js";

const router = Router();

const date = z.iso.date("Enter a valid date");
// An empty time from the form ("") means "all day".
const optionalTime = z
  .string()
  .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Times must look like 14:00")
  .optional();

const eventSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  description: z.string().trim().max(3000).optional(),
  category: z.enum(EVENT_CATEGORIES),
  startDate: date,
  endDate: date.optional().or(z.literal("")), // empty means a one-day event
  startTime: optionalTime,
  endTime: optionalTime,
  location: z.string().trim().max(150).optional(),
  audience: z.array(z.enum(AUDIENCES)).min(1, "Choose at least one audience"),
});

const rangeSchema = z.object({ from: date, to: date });

type EventRecord = {
  _id: unknown;
  title: string;
  description?: string | null;
  category: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  location?: string | null;
  audience: string[];
  author: unknown;
};

function eventView(e: EventRecord) {
  // After .populate("author") this is { _id, firstName, lastName }; before, just the id.
  const author = e.author as { _id?: unknown; firstName?: string; lastName?: string } | null;
  return {
    id: String(e._id),
    title: e.title,
    description: e.description ?? undefined,
    category: e.category,
    startDate: e.startDate,
    endDate: e.endDate,
    startTime: e.startTime || undefined,
    endTime: e.endTime || undefined,
    location: e.location || undefined,
    audience: e.audience,
    authorId: String(author?._id ?? e.author),
    authorName: author?.firstName ? `${author.firstName} ${author.lastName}` : undefined,
  };
}

// The validated form as saved fields. Checks the end isn't before the start.
function eventFields(data: z.infer<typeof eventSchema>) {
  const endDate = data.endDate || data.startDate;
  if (endDate < data.startDate) throw new ApiError(400, "The end date can't be before the start date.");
  if (data.endTime && !data.startTime) throw new ApiError(400, "Enter a start time, or leave both times empty.");
  if (data.startTime && data.endTime && endDate === data.startDate && data.endTime <= data.startTime) {
    throw new ApiError(400, "The end time must be after the start time.");
  }
  return {
    title: data.title,
    description: data.description || undefined,
    category: data.category,
    startDate: data.startDate,
    endDate,
    startTime: data.startTime || undefined,
    endTime: data.endTime || undefined,
    location: data.location || undefined,
    audience: data.audience,
  };
}

// Staff may only change events they created; admins may change any.
async function findEditableEvent(user: UserDoc, id: unknown) {
  const event = await SchoolEvent.findById(id).catch(() => null);
  if (!event) throw new ApiError(404, "Event not found.");
  if (user.role !== "admin" && String(event.author) !== user.id) {
    throw new ApiError(403, "You can only change events you created.");
  }
  return event;
}

// ---------- Public ----------

// GET /api/events/public — the next few public events, for the website's Home page.
router.get("/public", async (_req, res) => {
  const events = (await SchoolEvent.find({ audience: "public", endDate: { $gte: todayInKenya() } })
    .sort({ startDate: 1, startTime: 1 })
    .limit(4)
    .lean()) as unknown as EventRecord[];
  res.json({ events: events.map((e) => ({ ...eventView(e), authorId: undefined })) });
});

// ---------- Logged-in users ----------

// GET /api/events?from=2027-01-01&to=2027-01-31 — events that overlap the range.
router.get("/", requireAuth, async (req, res) => {
  const { from, to } = rangeSchema.parse(req.query);
  if (from > to) throw new ApiError(400, "The start date must be before the end date.");

  const role = req.user!.role;
  const filter: Record<string, unknown> = { startDate: { $lte: to }, endDate: { $gte: from } };
  if (role === "student" || role === "parent") filter.audience = { $in: [role, "public"] };

  const events = (await SchoolEvent.find(filter)
    .sort({ startDate: 1, startTime: 1 })
    .limit(500)
    .populate("author", "firstName lastName")
    .lean()) as unknown as EventRecord[];
  res.json({ events: events.map(eventView) });
});

router.post("/", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const fields = eventFields(eventSchema.parse(req.body));
  const event = await SchoolEvent.create({ ...fields, author: req.user!._id });
  res.status(201).json({ event: eventView(event.toObject() as unknown as EventRecord), message: "Event added." });
});

router.patch("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const event = await findEditableEvent(req.user!, req.params.id);
  // One field at a time, so a field emptied on the form (undefined) is removed from the event.
  for (const [key, value] of Object.entries(eventFields(eventSchema.parse(req.body)))) event.set(key, value);
  await event.save();
  res.json({ event: eventView(event.toObject() as unknown as EventRecord), message: "Event saved." });
});

router.delete("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const event = await findEditableEvent(req.user!, req.params.id);
  await event.deleteOne();
  res.json({ message: "Event deleted." });
});

export default router;
