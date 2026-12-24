// GET /api/maintenance — is the portal closed? (anyone; the website and portal ask every minute)
// PUT /api/maintenance — the super admin turns it on or off, with a message and an expected end.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireSuperAdmin } from "../../middleware/auth.js";
import { DEFAULT_MESSAGE, getMaintenance, setMaintenance } from "./maintenance.js";

const router = Router();

router.get("/", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const state = await getMaintenance();
  res.json({ on: state.on, message: state.message, until: state.until ?? null, changedAt: state.changedAt ?? null });
});

const schema = z.object({
  on: z.boolean(),
  message: z.string().trim().max(500, "Keep the message under 500 characters").optional(),
  until: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Choose a date and time, or leave it empty")
    .optional(),
});

router.put("/", requireAuth, requireSuperAdmin, async (req, res) => {
  const data = schema.parse(req.body);
  const state = await setMaintenance(
    { on: data.on, message: data.message || DEFAULT_MESSAGE, until: data.until || undefined },
    req.user!._id,
  );
  res.locals.auditLabel = state.on ? "Portal closed" : "Portal open"; // for the audit log
  res.json({
    on: state.on,
    message: state.message,
    until: state.until ?? null,
    changedAt: state.changedAt ?? null,
    notice: state.on
      ? "Maintenance mode is on. Only you can use the portal; everyone else sees the maintenance page."
      : "Maintenance mode is off. The portal is open to everyone again.",
  });
});

export default router;
