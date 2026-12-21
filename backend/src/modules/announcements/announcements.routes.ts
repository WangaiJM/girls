// Announcements: public list for the website, a feed for each role, and management for admin/staff.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { sendEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { EmailLog } from "../email/emailLog.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { AUDIENCES, Announcement, liveFilter } from "./announcement.model.js";

const router = Router();

// An empty date field from the form ("") means "no date".
const optionalDate = z.preprocess((value) => (value === "" ? null : value), z.coerce.date().nullable().optional());

const announcementSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  body: z.string().trim().min(10, "Message must be at least 10 characters").max(5000),
  audience: z.array(z.enum(AUDIENCES)).min(1, "Choose at least one audience"),
  pinned: z.boolean().default(false),
  publishAt: optionalDate,
  expiresAt: optionalDate,
  // Also email everyone in the audience who has an email address
  emailAudience: z.boolean().default(false),
});

// The announcement fields we read (works whether or not the author has been looked up).
type AnnouncementRecord = {
  id: string;
  title: string;
  body: string;
  audience: string[];
  pinned: boolean;
  publishAt: Date;
  expiresAt?: Date | null;
  author: unknown;
  emailedCount: number;
  emailedAt?: Date | null;
  createdAt: Date;
};

// What the browser gets for each announcement.
function toJson(announcement: AnnouncementRecord) {
  // After .populate("author") this is { _id, firstName, lastName }; before, just the id.
  const author = announcement.author as { firstName?: string; lastName?: string; _id?: unknown } | null;
  return {
    id: announcement.id,
    title: announcement.title,
    body: announcement.body,
    audience: announcement.audience,
    pinned: announcement.pinned,
    publishAt: announcement.publishAt,
    expiresAt: announcement.expiresAt,
    authorId: String(author?._id ?? announcement.author),
    authorName: author?.firstName ? `${author.firstName} ${author.lastName}` : undefined,
    emailedCount: announcement.emailedCount,
    emailedAt: announcement.emailedAt,
    createdAt: announcement.createdAt,
  };
}

// Staff may only change their own announcements; admins may change any.
function checkCanEdit(user: UserDoc, announcement: InstanceType<typeof Announcement>) {
  if (user.role === "admin") return;
  if (String(announcement.author) !== user.id) {
    throw new ApiError(403, "You can only change announcements you created.");
  }
}

function checkDates(publishAt?: Date | null, expiresAt?: Date | null) {
  if (publishAt && expiresAt && expiresAt <= publishAt) {
    throw new ApiError(400, "The expiry date must be after the publish date.");
  }
}

// Email everyone with an account in the chosen audience. Runs in the background
// so the person posting doesn't wait for every email to go out.
async function emailAudience(announcement: InstanceType<typeof Announcement>, author: UserDoc) {
  const roles = announcement.audience.filter((audience) => audience !== "public");
  const recipients = await User.find({
    role: { $in: roles },
    isActive: true,
    email: { $exists: true, $ne: "" },
    _id: { $ne: author._id },
  });

  announcement.emailedCount = recipients.length;
  announcement.emailedAt = new Date();
  await announcement.save();

  // These only join the mail queue, which sends them within the hourly limit
  // after any single emails (receipts, absences) that are waiting.
  for (const recipient of recipients) {
    await sendEmail({
      to: recipient.email!,
      category: "announcement",
      subject: `Announcement: ${announcement.title}`,
      bulk: true,
      batch: announcement.id,
      content: {
        greeting: `Dear ${recipient.firstName},`,
        // The body keeps the author's blank lines as separate paragraphs.
        paragraphs: [
          announcement.title,
          ...announcement.body.split(/\n\s*\n/),
          `Posted by ${author.firstName} ${author.lastName}. You can also read this in the school portal.`,
        ],
        button: { label: "Open announcements", path: "/portal/announcements" },
      },
    });
  }

  return recipients.length;
}

// How far each announcement's mailing has got, counted from the email log by batch.
async function mailingProgress(ids: string[]) {
  const progress = new Map<string, { waiting: number; sent: number; failed: number; bounced: number }>();
  if (ids.length === 0) return progress;
  const counts = await EmailLog.aggregate<{ _id: { batch: string; status: string }; count: number }>([
    { $match: { batch: { $in: ids } } },
    { $group: { _id: { batch: "$batch", status: "$status" }, count: { $sum: 1 } } },
  ]);
  for (const { _id, count } of counts) {
    const row = progress.get(_id.batch) ?? { waiting: 0, sent: 0, failed: 0, bounced: 0 };
    if (_id.status === "queued" || _id.status === "sending") row.waiting += count;
    else if (_id.status === "failed") row.failed += count;
    else if (_id.status === "bounced") row.bounced += count;
    else row.sent += count; // sent, or printed in development mode
    progress.set(_id.batch, row);
  }
  return progress;
}

// ---------- Public ----------

// GET /api/announcements/public  (for the website's Home page)
router.get("/public", async (_req, res) => {
  const announcements = await Announcement.find({ ...liveFilter(), audience: "public" })
    .sort({ pinned: -1, publishAt: -1 })
    .limit(6);
  res.json({ announcements: announcements.map(toJson) });
});

// ---------- Logged-in users ----------

// GET /api/announcements  (the feed for the logged-in user's role)
router.get("/", requireAuth, async (req, res) => {
  const role = req.user!.role;
  // Admins see everything; everyone else sees their own role's announcements plus public ones.
  const filter: Record<string, unknown> = liveFilter();
  if (role !== "admin") filter.audience = { $in: [role, "public"] };

  const announcements = await Announcement.find(filter)
    .sort({ pinned: -1, publishAt: -1 })
    .limit(50)
    .populate("author", "firstName lastName");
  res.json({ announcements: announcements.map(toJson) });
});

// GET /api/announcements/manage  (every announcement, including scheduled and expired)
router.get("/manage", requireAuth, requireRole("admin", "staff"), async (_req, res) => {
  const announcements = await Announcement.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("author", "firstName lastName");
  const progress = await mailingProgress(announcements.filter((a) => a.emailedCount > 0).map((a) => a.id as string));
  res.json({ announcements: announcements.map((a) => ({ ...toJson(a), emailProgress: progress.get(a.id as string) })) });
});

router.post("/", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const data = announcementSchema.parse(req.body);
  checkDates(data.publishAt, data.expiresAt);

  const announcement = await Announcement.create({
    title: data.title,
    body: data.body,
    audience: data.audience,
    pinned: data.pinned,
    publishAt: data.publishAt ?? new Date(),
    expiresAt: data.expiresAt ?? undefined,
    author: req.user!._id,
  });

  let message = "Announcement posted.";
  if (data.emailAudience) {
    const hasRoles = data.audience.some((audience) => audience !== "public");
    if (hasRoles) {
      emailAudience(announcement, req.user!).catch((error) => console.error("Announcement email failed:", error));
      message = "Announcement posted. Emails are being sent to the audience.";
    } else {
      message = "Announcement posted. No emails sent: public announcements only show on the website.";
    }
  }

  await announcement.populate("author", "firstName lastName");
  res.status(201).json({ announcement: toJson(announcement), message });
});

router.patch("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const data = announcementSchema.partial().parse(req.body);
  const announcement = await Announcement.findById(req.params.id).catch(() => null);
  if (!announcement) throw new ApiError(404, "Announcement not found.");
  checkCanEdit(req.user!, announcement);

  if (data.title !== undefined) announcement.title = data.title;
  if (data.body !== undefined) announcement.body = data.body;
  if (data.audience !== undefined) announcement.audience = data.audience;
  if (data.pinned !== undefined) announcement.pinned = data.pinned;
  if (data.publishAt !== undefined) announcement.publishAt = data.publishAt ?? new Date();
  if (data.expiresAt !== undefined) announcement.expiresAt = data.expiresAt ?? undefined;
  checkDates(announcement.publishAt, announcement.expiresAt);

  await announcement.save();
  await announcement.populate("author", "firstName lastName");
  res.json({ announcement: toJson(announcement), message: "Announcement updated." });
});

router.delete("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const announcement = await Announcement.findById(req.params.id).catch(() => null);
  if (!announcement) throw new ApiError(404, "Announcement not found.");
  checkCanEdit(req.user!, announcement);

  await announcement.deleteOne();
  res.json({ message: "Announcement deleted." });
});

export default router;
