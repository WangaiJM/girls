// Website page content: what admins have changed on the public pages.
// Anyone can read it (the website needs it); only admins can change it. A save goes live at once.
import { Router } from "express";
import { z } from "zod";
import { isSuperAdmin, requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { todayInKenya } from "../attendance/attendance.model.js";
import { SchoolClass } from "../classes/schoolClass.model.js";
import { Student } from "../students/student.model.js";
import { Subject } from "../subjects/subject.model.js";
import { User } from "../users/user.model.js";
import { checkLetterhead } from "./letterhead.js";
import { PageContent, SITE_PAGES } from "./pageContent.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();

// The website decides which fields a page has; here we only check the general shape:
// each field is text, or a list of items whose fields are text (e.g. carousel slides).
const fieldKey = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/, "Unknown field name");
const text = z.string().max(20000, "Text is too long");
const listItem = z.record(fieldKey, text).refine((item) => Object.keys(item).length <= 20, "Too many fields");
const contentSchema = z
  .record(fieldKey, z.union([text, z.array(listItem).max(60, "A list can have at most 60 items")]))
  .refine((content) => Object.keys(content).length <= 100, "Too many fields");

const saveSchema = z.object({ content: contentSchema });

function pageId(value: unknown) {
  const page = SITE_PAGES.find((p) => p === value);
  if (!page) throw new ApiError(404, "Unknown page.");
  return page;
}

type PageRecord = {
  page: string;
  content?: Record<string, unknown>;
  previous?: Record<string, unknown>;
  updatedAt?: Date;
  updatedBy?: { firstName?: string; lastName?: string } | null;
};

// ---------- Public ----------

// GET /api/site/pages/home — the fields an admin has changed (empty when none).
router.get("/pages/:page", async (req, res) => {
  const page = pageId(req.params.page);
  const doc = (await PageContent.findOne({ page }).lean()) as unknown as PageRecord | null;
  res.set("Cache-Control", "no-cache"); // edits must show straight away
  res.json({ content: doc?.content ?? {} });
});

// GET /api/site/numbers — live counts for "School in Numbers" on the Home page.
// Only totals, never names. Staff means active staff logins (admin accounts aren't counted);
// classes are this school year's streams.
router.get("/numbers", async (_req, res) => {
  const year = Number(todayInKenya().slice(0, 4));
  const [students, staff, subjects, classes] = await Promise.all([
    Student.countDocuments({ status: "active" }),
    User.countDocuments({ role: "staff", isActive: true }),
    Subject.countDocuments(),
    SchoolClass.countDocuments({ year }),
  ]);
  res.set("Cache-Control", "public, max-age=300"); // a few minutes old is fine for these
  res.json({ students, staff, subjects, classes });
});

// ---------- Admins ----------

// GET /api/site/pages — when each page was last changed and by whom.
router.get("/pages", requireAuth, requireRole("admin"), async (req, res) => {
  const docs = (await PageContent.find().populate(personFor(req.user, "updatedBy")).lean()) as unknown as PageRecord[];
  const pages = docs.map((d) => ({
    page: d.page,
    changedFields: Object.keys(d.content ?? {}).length,
    canUndo: d.previous !== undefined && d.previous !== null,
    updatedAt: d.updatedAt,
    updatedByName: d.updatedBy?.firstName ? `${d.updatedBy.firstName} ${d.updatedBy.lastName}` : undefined,
  }));
  res.json({ pages });
});

// PUT /api/site/pages/home  { content } — replaces the page's changes. { content: {} } restores the original.
router.put("/pages/:page", requireAuth, requireRole("admin"), async (req, res) => {
  const page = pageId(req.params.page);
  const { content } = saveSchema.parse(req.body);
  if (page === "site") await checkLetterhead(content.letterhead); // it goes on the PDFs too
  const existing = (await PageContent.findOne({ page }).lean()) as unknown as PageRecord | null;
  // Throwing away all of a page's changes at once is for the super admin only.
  const isRestore = Object.keys(content).length === 0 && Object.keys(existing?.content ?? {}).length > 0;
  if (isRestore && !isSuperAdmin(req.user)) throw new ApiError(403, "Only the author can restore a page to its original text.");
  await PageContent.updateOne(
    { page },
    { $set: { content, previous: existing?.content ?? {}, updatedBy: req.user!._id } },
    { upsert: true },
  );
  const message = Object.keys(content).length === 0 ? "Original page restored. It is live now." : "Page saved. It is live now.";
  res.json({ content, message });
});

// POST /api/site/pages/home/undo — swaps the page back to how it was before the last save.
// Pressing it again swaps back, so an undo can itself be undone.
router.post("/pages/:page/undo", requireAuth, requireRole("admin"), async (req, res) => {
  const page = pageId(req.params.page);
  const existing = (await PageContent.findOne({ page }).lean()) as unknown as PageRecord | null;
  if (!existing || !existing.previous) throw new ApiError(400, "There is no earlier version of this page to go back to.");
  await PageContent.updateOne(
    { page },
    { $set: { content: existing.previous, previous: existing.content ?? {}, updatedBy: req.user!._id } },
  );
  res.json({ content: existing.previous, message: "Last save undone. The earlier version is live now." });
});

export default router;
