// Admin-only view of the email log: the most recent emails and whether they were sent.
import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { EmailLog } from "./emailLog.model.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

// GET /api/email-log?status=failed
router.get("/", async (req, res) => {
  const filter: Record<string, unknown> = {};
  const status = req.query.status;
  if (status === "sent" || status === "logged" || status === "failed") filter.status = status;

  const emails = await EmailLog.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ emails });
});

export default router;
