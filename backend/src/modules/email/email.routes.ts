// Admin-only view of the email log (which is also the outbox): recent emails and how each went,
// what is waiting in the queue, retrying a failed email, and sending a test email.
import { Router } from "express";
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

// GET /api/email-log?status=failed — the latest 200 (without the email bodies), plus queue figures.
router.get("/", async (req, res) => {
  const filter: Record<string, unknown> = {};
  const status = req.query.status;
  if (typeof status === "string" && (EMAIL_STATUSES as readonly string[]).includes(status)) filter.status = status;

  const [emails, waiting, lastHour] = await Promise.all([
    EmailLog.find(filter).select("-text -html").sort({ createdAt: -1 }).limit(200),
    EmailLog.countDocuments({ status: { $in: ["queued", "sending"] } }),
    sentInLastHour(),
  ]);

  res.json({
    emails,
    queue: {
      // "live" = really sending through SMTP; "development" = printed in the terminal only
      mode: smtpConfigured ? "live" : "development",
      waiting,
      sentLastHour: lastHour,
      maxPerHour: env.MAIL_MAX_PER_HOUR,
    },
    bounceCheck: bounceCheckStatus,
  });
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

// POST /api/email-log/test — email the admin straight away and report what the mail server said.
router.post("/test", async (req, res) => {
  const to = req.user!.email;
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
