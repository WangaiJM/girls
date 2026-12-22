// Announcements: public list for the website, a feed for each role, and management for admin/staff.
// Attachments (pictures and PDFs) are uploaded first, then listed by id when the announcement is saved.
import express, { Router } from "express";
import { z } from "zod";
import { optionalUser, requireAuth, requireRole } from "../../middleware/auth.js";
import { sendEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { EmailLog } from "../email/emailLog.model.js";
import { looksLike, MAX_IMAGE_BYTES, MAX_PDF_BYTES, MEDIA_TYPES } from "../site/media.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { AUDIENCES, Announcement, liveFilter } from "./announcement.model.js";
import { AnnouncementFile, MAX_ATTACHMENTS } from "./announcementFile.model.js";
import { attachmentLines, emailParagraphs } from "./announcementText.js";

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
  // Ids of uploaded files, in the order they should be shown
  attachments: z.array(z.string()).max(MAX_ATTACHMENTS, `At most ${MAX_ATTACHMENTS} attachments`).optional(),
});

type Attachment = { file: unknown; name: string; mimeType: string; size: number };

// The announcement fields we read (works whether or not the author has been looked up).
type AnnouncementRecord = {
  id: string;
  title: string;
  body: string;
  attachments?: Attachment[];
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
    attachments: (announcement.attachments ?? []).map((a) => ({
      id: String(a.file),
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
    })),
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

// Checks the attachment ids sent with a save and returns them as the announcement stores them.
// Each file must be on this announcement already, or a new upload by this user (admins: anyone's).
async function checkAttachments(ids: string[], user: UserDoc, announcementId?: string): Promise<Attachment[]> {
  const unique = [...new Set(ids)];
  // A malformed id makes the lookup throw; treat it as "not found".
  const files = await AnnouncementFile.find({ _id: { $in: unique } })
    .select("-data")
    .catch(() => []);
  return unique.map((id) => {
    const file = files.find((f) => f.id === id);
    const onThis = file?.announcement && String(file.announcement) === announcementId;
    const freshUpload = file && !file.announcement && (user.role === "admin" || String(file.uploadedBy) === user.id);
    if (!file || !(onThis || freshUpload)) {
      throw new ApiError(400, "An attached file was not found. Remove it and upload it again.");
    }
    return { file: file._id, name: file.name, mimeType: file.mimeType, size: file.size };
  });
}

// After a save: join the listed files to the announcement and delete any it no longer lists.
async function saveAttachments(announcementId: string, attachments: Attachment[]) {
  const ids = attachments.map((a) => a.file);
  await AnnouncementFile.updateMany({ _id: { $in: ids } }, { announcement: announcementId });
  await AnnouncementFile.deleteMany({ announcement: announcementId, _id: { $nin: ids } });
}

function isLive(announcement: { publishAt: Date; expiresAt?: Date | null }) {
  const now = new Date();
  return announcement.publishAt <= now && (!announcement.expiresAt || announcement.expiresAt > now);
}

// Who may open an attached file: the same people who can see its announcement.
// Admins and staff manage every announcement, so they may open any file.
function canOpenFile(
  file: { uploadedBy: unknown },
  announcement: InstanceType<typeof Announcement> | null,
  user: UserDoc | null,
) {
  if (!announcement) {
    // Uploaded but not saved yet: only the person who uploaded it (or an admin), for the form's preview.
    return !!user && (user.role === "admin" || String(file.uploadedBy) === user.id);
  }
  if (isLive(announcement) && announcement.audience.includes("public")) return true;
  if (!user) return false;
  if (user.role === "admin" || user.role === "staff") return true;
  return isLive(announcement) && announcement.audience.includes(user.role);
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
        // The body keeps the author's blank lines as separate paragraphs, with the formatting
        // marks taken out. Attachments are only listed: the files stay in the portal.
        paragraphs: [
          announcement.title,
          ...emailParagraphs(announcement.body),
          ...attachmentLines(announcement.attachments),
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

// GET /api/announcements/files/:id — an attached file, for anyone who can see its announcement.
// Files on a public announcement open without logging in (the Home page shows them).
router.get("/files/:id", async (req, res) => {
  const file = await AnnouncementFile.findById(req.params.id).catch(() => null);
  if (!file) throw new ApiError(404, "File not found.");
  const announcement = file.announcement ? await Announcement.findById(file.announcement) : null;
  const user = await optionalUser(req);
  if (!canOpenFile(file, announcement, user)) {
    if (!user) throw new ApiError(401, "Please log in to the school portal to open this file.");
    throw new ApiError(403, "This file belongs to an announcement you can't see.");
  }

  const isPublic = !!announcement && isLive(announcement) && announcement.audience.includes("public");
  // Who may see a file can change (audience or dates edited), so browsers keep it only for an hour,
  // and only private files are kept out of shared caches.
  res.set("Cache-Control", `${isPublic ? "public" : "private"}, max-age=3600`);
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.set("Content-Disposition", `inline; filename="${file.name.replace(/[^\w .-]/g, "_")}"`);
  res.type(file.mimeType).send(file.data);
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

// POST /api/announcements/files?name=circular.pdf — the request body is the file itself, sent with
// its Content-Type. Returns the id to list in the announcement's attachments when saving.
const fileNameSchema = z.object({
  name: z.string("The file needs a name").trim().min(1, "The file needs a name").max(150),
});

router.post(
  "/files",
  requireAuth,
  requireRole("admin", "staff"),
  express.raw({ type: [...MEDIA_TYPES], limit: MAX_PDF_BYTES }),
  async (req, res) => {
    const { name } = fileNameSchema.parse(req.query);
    const mimeType = MEDIA_TYPES.find((t) => t === req.get("Content-Type"));
    // express.raw only reads the allowed types; anything else leaves no file here.
    if (!Buffer.isBuffer(req.body) || !mimeType) {
      throw new ApiError(400, "Attach a JPG, PNG, WebP or GIF picture, or a PDF.");
    }
    const data = req.body as Buffer;
    if (data.length === 0) throw new ApiError(400, "The file is empty.");
    if (mimeType.startsWith("image/") && data.length > MAX_IMAGE_BYTES) {
      throw new ApiError(400, "Pictures can be at most 5 MB.");
    }
    if (!looksLike(mimeType, data)) throw new ApiError(400, "This file doesn't look like the type its name says.");

    // Tidy up uploads from forms that were never saved (a day is plenty to finish a form).
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await AnnouncementFile.deleteMany({ announcement: { $exists: false }, createdAt: { $lt: dayAgo } });

    const file = await AnnouncementFile.create({ name, mimeType, size: data.length, data, uploadedBy: req.user!._id });
    res.status(201).json({ file: { id: file.id, name, mimeType, size: data.length } });
  },
);

router.post("/", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const data = announcementSchema.parse(req.body);
  checkDates(data.publishAt, data.expiresAt);
  const attachments = await checkAttachments(data.attachments ?? [], req.user!);

  const announcement = await Announcement.create({
    title: data.title,
    body: data.body,
    attachments,
    audience: data.audience,
    pinned: data.pinned,
    publishAt: data.publishAt ?? new Date(),
    expiresAt: data.expiresAt ?? undefined,
    author: req.user!._id,
  });
  await saveAttachments(announcement.id, attachments);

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

  let attachments: Attachment[] | undefined;
  if (data.attachments !== undefined) {
    attachments = await checkAttachments(data.attachments, req.user!, announcement.id);
    announcement.set("attachments", attachments);
  }

  await announcement.save();
  if (attachments) await saveAttachments(announcement.id, attachments);
  await announcement.populate("author", "firstName lastName");
  res.json({ announcement: toJson(announcement), message: "Announcement updated." });
});

router.delete("/:id", requireAuth, requireRole("admin", "staff"), async (req, res) => {
  const announcement = await Announcement.findById(req.params.id).catch(() => null);
  if (!announcement) throw new ApiError(404, "Announcement not found.");
  checkCanEdit(req.user!, announcement);

  await announcement.deleteOne();
  await AnnouncementFile.deleteMany({ announcement: announcement._id });
  res.json({ message: "Announcement deleted." });
});

export default router;
