// Super-admin view of the email log (which is also the outbox): emails and bulk mailings and how
// each went, what is waiting in the queue, retrying a failed email, and sending a test email.
import { Router } from "express";
import type { PipelineStage } from "mongoose";
import { env } from "../../config/env.js";
import { requireAuth, requireSuperAdmin } from "../../middleware/auth.js";
import { bounceCheckStatus } from "../../services/bounceCheck.js";
import { kickQueue, sentInLastHour, smtpConfigured } from "../../services/mailQueue.js";
import { sendTestEmail } from "../../services/mailer.js";
import { ApiError } from "../../utils/ApiError.js";
import { EMAIL_STATUSES, EmailLog } from "./emailLog.model.js";

const router = Router();

// A system setting: only the super admin sees the email log, retries and sends test emails.
router.use(requireAuth, requireSuperAdmin);

const PAGE_SIZE = 50;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// The list's filters, shared by the main list and one mailing's emails.
// "queued" (the Waiting tab) also covers emails being sent right now.
function emailFilter(query: Record<string, unknown>, withStatus = true) {
  const filter: Record<string, unknown> = {};
  const { status, category, q, from, to } = query;
  if (withStatus && typeof status === "string" && (EMAIL_STATUSES as readonly string[]).includes(status)) {
    filter.status = status === "queued" ? { $in: ["queued", "sending"] } : status;
  }
  if (typeof category === "string" && category) filter.category = category;
  if (typeof q === "string" && q.trim()) {
    const pattern = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ to: pattern }, { subject: pattern }];
  }
  // Dates are whole days in Kenyan time, the same as the audit log.
  const createdAt: Record<string, Date> = {};
  if (typeof from === "string" && DATE.test(from)) createdAt.$gte = new Date(`${from}T00:00:00+03:00`);
  if (typeof to === "string" && DATE.test(to)) createdAt.$lte = new Date(`${to}T23:59:59.999+03:00`);
  if (Object.keys(createdAt).length > 0) filter.createdAt = createdAt;
  return filter;
}

type GroupRow = { _id: string; lastAt: Date; matching: number; email: Record<string, unknown> & { batch?: string } };

// GET /api/email-log?status=&category=&q=&from=&to=&before=
// Rows of 50, newest first. A bulk mailing (emails sharing a batch, e.g. one announcement)
// is ONE row with its counts, so 300 parents don't fill the list; other emails are a row each.
router.get("/", async (req, res) => {
  const filter = emailFilter(req.query);

  // Paging: "before" is the last row's time and key, so the next page carries on after it.
  const paging: PipelineStage[] = [];
  const before = typeof req.query.before === "string" ? req.query.before : "";
  const [beforeAt, beforeKey] = before.split("|");
  if (beforeAt && beforeKey && !Number.isNaN(Date.parse(beforeAt))) {
    const at = new Date(beforeAt);
    paging.push({ $match: { $or: [{ lastAt: { $lt: at } }, { lastAt: at, _id: { $lt: beforeKey } }] } });
  }

  const groups = (await EmailLog.aggregate([
    { $match: filter },
    { $project: { text: 0, html: 0 } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: { $ifNull: ["$batch", { $toString: "$_id" }] },
        lastAt: { $max: "$createdAt" },
        matching: { $sum: 1 },
        email: { $first: "$$ROOT" }, // the newest, for a mailing's subject and type
      },
    },
    ...paging,
    { $sort: { lastAt: -1, _id: -1 } },
    { $limit: PAGE_SIZE + 1 },
  ])) as GroupRow[];
  const hasMore = groups.length > PAGE_SIZE;
  const page = groups.slice(0, PAGE_SIZE);

  // A mailing's counts cover all of it, not just the emails matching the filters.
  const batches = page.filter((g) => g.email.batch).map((g) => g._id);
  const countRows = batches.length
    ? ((await EmailLog.aggregate([
        { $match: { batch: { $in: batches } } },
        { $group: { _id: { batch: "$batch", status: "$status" }, n: { $sum: 1 } } },
      ])) as { _id: { batch: string; status: string }; n: number }[])
    : [];
  const countsFor = (batch: string) => {
    const counts: Record<string, number> = {};
    for (const row of countRows) if (row._id.batch === batch) counts[row._id.status] = row.n;
    return counts;
  };

  const rows = page.map((g) => {
    if (!g.email.batch) return { kind: "email", key: g._id, lastAt: g.lastAt, ...g.email };
    const counts = countsFor(g._id);
    return {
      kind: "mailing",
      key: g._id,
      batch: g._id,
      lastAt: g.lastAt,
      subject: g.email.subject,
      category: g.email.category,
      matching: g.matching,
      total: Object.values(counts).reduce((sum, n) => sum + n, 0),
      counts,
    };
  });
  const last = page[page.length - 1];

  // Figures for the tiles, and the count on each status tab (with the other filters applied).
  const weekAgo = new Date(Date.now() - 7 * DAY_MS);
  const [waiting, lastHour, failedWeek, bouncedWeek, statusRows] = await Promise.all([
    EmailLog.countDocuments({ status: { $in: ["queued", "sending"] } }),
    sentInLastHour(),
    EmailLog.countDocuments({ status: "failed", updatedAt: { $gte: weekAgo } }),
    EmailLog.countDocuments({ status: "bounced", bouncedAt: { $gte: weekAgo } }),
    EmailLog.aggregate([{ $match: emailFilter(req.query, false) }, { $group: { _id: "$status", n: { $sum: 1 } } }]) as Promise<
      { _id: string; n: number }[]
    >,
  ]);
  const statusCounts: Record<string, number> = {};
  for (const row of statusRows) statusCounts[row._id] = row.n;

  res.json({
    rows,
    hasMore,
    next: hasMore && last ? `${last.lastAt.toISOString()}|${last._id}` : undefined,
    summary: {
      // "live" = really sending through SMTP; "development" = printed in the terminal only
      mode: smtpConfigured ? "live" : "development",
      waiting,
      sentLastHour: lastHour,
      maxPerHour: env.MAIL_MAX_PER_HOUR,
      failedWeek,
      bouncedWeek,
      statusCounts,
      bounceCheck: bounceCheckStatus,
    },
  });
});

// GET /api/email-log/mailings/:batch?status=&q= — the emails in one mailing (without bodies), newest first.
router.get("/mailings/:batch", async (req, res) => {
  const filter = { ...emailFilter(req.query), batch: String(req.params.batch) };
  const [emails, matching] = await Promise.all([
    EmailLog.find(filter).select("-text -html").sort({ createdAt: -1 }).limit(500),
    EmailLog.countDocuments(filter),
  ]);
  res.json({ emails, matching });
});

// GET /api/email-log/:id — one email with its text and HTML, to read it as it was sent.
router.get("/:id", async (req, res) => {
  const email = await EmailLog.findById(req.params.id).catch(() => null);
  if (!email) throw new ApiError(404, "Email not found.");
  res.json({ email });
});

// POST /api/email-log/:id/retry — put a failed email back in the queue.
router.post("/:id/retry", async (req, res) => {
  const email = await EmailLog.findById(req.params.id).catch(() => null);
  if (!email) throw new ApiError(404, "Email not found.");
  if (email.status !== "failed") throw new ApiError(400, "Only a failed email can be sent again.");
  if (!email.text) throw new ApiError(400, "This email is from before emails were kept in the log, so it can't be sent again.");
  if (!smtpConfigured) throw new ApiError(400, "Emails aren't being sent: SMTP_HOST is empty (development mode).");

  const updated = await EmailLog.findOneAndUpdate(
    { _id: email._id, status: "failed" },
    { $set: { status: "queued", attempts: 0, nextAttemptAt: new Date() }, $unset: { error: 1 } },
    { returnDocument: "after" },
  ).select("-text -html");
  if (!updated) throw new ApiError(409, "This email has already been sent again.");
  kickQueue();
  res.json({ email: updated });
});

// POST /api/email-log/test — send a test email straight away and report what the mail server said.
// It goes to MAIL_TEST_TO when set, otherwise to the admin who pressed the button.
router.post("/test", async (req, res) => {
  const to = env.MAIL_TEST_TO || req.user!.email;
  if (!to) throw new ApiError(400, "Your account has no email address to send the test to.");
  const result = await sendTestEmail(to);
  if (!result.ok) throw new ApiError(502, `The mail server refused the test email: ${result.error}`);
  res.json({
    message:
      result.mode === "logged"
        ? `Development mode: the test email to ${to} was printed in the backend terminal, not sent.`
        : `Test email sent to ${to}. Check that inbox (and the spam folder).`,
  });
});

export default router;
