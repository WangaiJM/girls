// The Audit Log: read-only, for the super admin.
import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { requireAuth, requireSuperAdmin } from "../../middleware/auth.js";
import { AuditLog } from "./auditLog.model.js";

const router = Router();
router.use(requireAuth, requireSuperAdmin);

const PAGE_SIZE = 50;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/audit?from=2026-12-01&to=2026-12-22&area=users&who=jane&before=<id>
// Newest first, 50 at a time; pass the last row's id as `before` for the next page.
router.get("/", async (req, res) => {
  const { from, to, area, who, before } = req.query;
  const filter: Record<string, unknown> = {};
  const at: Record<string, Date> = {};

  // Dates are days in Kenyan time.
  if (typeof from === "string" && DATE.test(from)) at.$gte = new Date(`${from}T00:00:00+03:00`);
  if (typeof to === "string" && DATE.test(to)) at.$lte = new Date(`${to}T23:59:59.999+03:00`);
  if (Object.keys(at).length > 0) filter.at = at;

  // Ids grow with time, so they page reliably even when two rows share the same moment.
  if (typeof before === "string" && isValidObjectId(before)) filter._id = { $lt: before };

  if (typeof area === "string" && area) filter.area = area;
  if (typeof who === "string" && who.trim()) {
    const pattern = new RegExp(who.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    // The typed text also finds failed logins by the name that was tried.
    filter.$or = [{ actorName: pattern }, { "details.login": pattern }];
  }

  const rows = await AuditLog.find(filter)
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1)
    .lean();

  res.json({
    entries: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, id: String(row._id), _id: undefined })),
    hasMore: rows.length > PAGE_SIZE,
  });
});

export default router;
