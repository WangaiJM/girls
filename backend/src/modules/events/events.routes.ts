// The school calendar. Admins and staff add events (staff change only their own).
// Staff and admins see every event; students and parents see their role's and public ones.
// Public upcoming events also show on the website's Home page.
// A repeating event is one saved event; each of its dates is sent as its own event (same id,
// that date's startDate/endDate) with seriesStartDate/seriesEndDate for editing the series.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { AUDIENCES } from "../announcements/announcement.model.js";
import { todayInKenya } from "../attendance/attendance.model.js";
import type { UserDoc } from "../users/user.model.js";
import { EVENT_CATEGORIES, SchoolEvent } from "./event.model.js";
import { REPEATS, addDays, isOccurrence, occurrences, repeatProblem, seriesLastDate } from "./repeat.js";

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
  repeat: z.enum(REPEATS).optional(),
  repeatUntil: date.optional().or(z.literal("")),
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
  repeat?: string | null;
  repeatUntil?: string | null;
  skipDates?: string[] | null;
};

// One date of an event: `on` is that date's start and end (the event's own for a one-off).
function eventView(e: EventRecord, on?: { startDate: string; endDate: string }) {
  // After .populate("author") this is { _id, firstName, lastName }; before, just the id.
  const author = e.author as { _id?: unknown; firstName?: string; lastName?: string } | null;
  return {
    id: String(e._id),
    title: e.title,
    description: e.description ?? undefined,
    category: e.category,
    startDate: on?.startDate ?? e.startDate,
    endDate: on?.endDate ?? e.endDate,
    startTime: e.startTime || undefined,
    endTime: e.endTime || undefined,
    location: e.location || undefined,
    audience: e.audience,
    authorId: String(author?._id ?? e.author),
    authorName: author?.firstName ? `${author.firstName} ${author.lastName}` : undefined,
    ...(e.repeat && e.repeat !== "none"
      ? { repeat: e.repeat, repeatUntil: e.repeatUntil || undefined, seriesStartDate: e.startDate, seriesEndDate: e.endDate }
      : {}),
  };
}

// Every date of these events within from..to, as views, in date order.
function datesInRange(events: EventRecord[], from: string, to: string) {
  return events
    .flatMap((e) => occurrences(e, from, to).map((on) => eventView(e, on)))
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

// Events with a date in from..to (repeating ones whose series overlaps it).
function rangeFilter(from: string, to: string): Record<string, unknown> {
  return {
    startDate: { $lte: to },
    $or: [{ lastDate: { $gte: from } }, { lastDate: { $exists: false }, endDate: { $gte: from } }],
  };
}

// The validated form as saved fields. Checks the end isn't before the start, and the repeat.
// `oneDate`: a single date taken out of a series, which never repeats.
function eventFields(data: z.infer<typeof eventSchema>, oneDate = false) {
  const endDate = data.endDate || data.startDate;
  if (endDate < data.startDate) throw new ApiError(400, "The end date can't be before the start date.");
  if (data.endTime && !data.startTime) throw new ApiError(400, "Enter a start time, or leave both times empty.");
  if (data.startTime && data.endTime && endDate === data.startDate && data.endTime <= data.startTime) {
    throw new ApiError(400, "The end time must be after the start time.");
  }
  const repeat = oneDate ? "none" : (data.repeat ?? "none");
  const repeatUntil = repeat === "none" ? undefined : data.repeatUntil || undefined;
  const series = { startDate: data.startDate, endDate, repeat, repeatUntil };
  const problem = repeatProblem(series);
  if (problem) throw new ApiError(400, problem);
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
    repeat,
    repeatUntil,
    lastDate: seriesLastDate(series),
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
  // The next dates over the coming year, repeating events included, then the first four.
  const today = todayInKenya();
  const inAYear = addDays(today, 366);
  const events = (await SchoolEvent.find({ audience: "public", ...rangeFilter(today, inAYear) })
    .sort({ startDate: 1, startTime: 1 })
    .limit(200)
    .lean()) as unknown as EventRecord[];
  const next = datesInRange(events, today, inAYear).slice(0, 4);
  res.json({ events: next.map((e) => ({ ...e, authorId: undefined })) });
});

// ---------- Logged-in users ----------

// GET /api/events?from=2027-01-01&to=2027-01-31 — events that overlap the range.
router.get("/", requireAuth, async (req, res) => {
  const { from, to } = rangeSchema.parse(req.query);
  if (from > to) throw new ApiError(400, "The start date must be before the end date.");

  const role = req.user!.role;
  const filter = rangeFilter(from, to);
  if (role === "student" || role === "parent") filter.audience = { $in: [role, "public"] };

  const events = (await SchoolEvent.find(filter)
    .sort({ startDate: 1, startTime: 1 })
    .limit(500)
    .populate("author", "firstName lastName")
    .lean()) as unknown as EventRecord[];
  res.json({ events: datesInRange(events, from, to).slice(0, 1000) });
});

router.post("/", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const fields = eventFields(eventSchema.parse(req.body));
  const event = await SchoolEvent.create({ ...fields, author: req.user!._id });
  res.status(201).json({ event: eventView(event.toObject() as unknown as EventRecord), message: "Event added." });
});

// Edits the event, or the whole series of a repeating one.
router.patch("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const event = await findEditableEvent(req.user!, req.params.id);
  // One field at a time, so a field emptied on the form (undefined) is removed from the event.
  for (const [key, value] of Object.entries(eventFields(eventSchema.parse(req.body)))) event.set(key, value);
  // Dates taken out earlier stay out only while they are still dates of the series.
  const skipDates = (event.skipDates ?? []).filter((d) => isOccurrence({ ...event.toObject(), skipDates: [] }, d));
  event.set("skipDates", skipDates.length ? skipDates : undefined);
  await event.save();
  res.json({ event: eventView(event.toObject() as unknown as EventRecord), message: "Event saved." });
});

// A single date of a repeating event, e.g. /:id/dates/2027-02-04.
async function findSeriesDate(user: UserDoc, id: unknown, day: unknown) {
  const event = await findEditableEvent(user, id);
  const on = date.parse(day);
  if (!event.repeat || event.repeat === "none") throw new ApiError(400, "This event doesn't repeat.");
  if (!isOccurrence(event.toObject(), on)) throw new ApiError(404, "The event isn't on that date.");
  return { event, on };
}

function skipDate(event: InstanceType<typeof SchoolEvent>, on: string) {
  event.set("skipDates", [...(event.skipDates ?? []), on].sort());
}

// DELETE /api/events/:id/dates/:date — takes one date out of a repeating event.
router.delete("/:id/dates/:date", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const { event, on } = await findSeriesDate(req.user!, req.params.id, req.params.date);
  skipDate(event, on);
  await event.save();
  res.locals.auditLabel = `${event.title}, ${on}`;
  res.json({ message: "That date was removed. The other dates are unchanged." });
});

// PUT /api/events/:id/dates/:date — changes one date of a repeating event: that date leaves
// the series and becomes an event of its own with the details sent.
router.put("/:id/dates/:date", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const { event, on } = await findSeriesDate(req.user!, req.params.id, req.params.date);
  const fields = eventFields(eventSchema.parse(req.body), true);
  const single = await SchoolEvent.create({ ...fields, author: event.author });
  skipDate(event, on);
  await event.save();
  res.locals.auditLabel = `${event.title}, ${on}`;
  res.json({ event: eventView(single.toObject() as unknown as EventRecord), message: "Saved for that date only." });
});

router.delete("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const event = await findEditableEvent(req.user!, req.params.id);
  await event.deleteOne();
  res.json({ message: "Event deleted." });
});

export default router;
