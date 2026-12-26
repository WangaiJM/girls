// Year-end promotion. Admin only: preview, run, the log of past runs, and undo.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole, requireSuperAdmin } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { buildPlan, runPromotion, summarise, undoPromotion } from "./promotion.js";
import { PromotionRun, type PromotionEntry } from "./promotionRun.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

const promoteSchema = z.object({
  fromYear: z.number().int().min(2020, "Enter a valid year").max(2100, "Enter a valid year"),
  repeatIds: z.array(z.string()).default([]), // students staying in their grade
});

type PersonRef = { firstName: string; lastName: string } | null | undefined;

type RunRecord = {
  _id: unknown;
  fromYear: number;
  toYear: number;
  runBy?: PersonRef;
  undoneBy?: PersonRef;
  entries: PromotionEntry[];
  createdClasses: unknown[];
  undoneAt?: Date;
  createdAt: Date;
};

function personName(p: PersonRef) {
  return p ? `${p.firstName} ${p.lastName}` : undefined;
}

function runView(run: RunRecord, latestId: string | undefined) {
  return {
    id: String(run._id),
    fromYear: run.fromYear,
    toYear: run.toYear,
    runBy: personName(run.runBy),
    createdAt: run.createdAt,
    undoneAt: run.undoneAt,
    undoneBy: personName(run.undoneBy),
    counts: summarise(run.entries),
    classesCreated: run.createdClasses.length,
    canUndo: !run.undoneAt && String(run._id) === latestId,
  };
}

// The newest run that hasn't been undone: the only one that can be undone.
async function latestRunId() {
  const latest = await PromotionRun.findOne({ undoneAt: null }).sort({ createdAt: -1 }).select("_id").lean();
  return latest ? String(latest._id) : undefined;
}

// POST /api/promotion/preview { fromYear, repeatIds } — what would happen, nothing is changed.
router.post("/preview", async (req, res) => {
  const data = promoteSchema.parse(req.body);
  const plan = await buildPlan(data.fromYear, data.repeatIds);
  res.json({ ...plan, rows: plan.rows.map(({ userId: _userId, ...row }) => row) });
});

// POST /api/promotion/run { fromYear, repeatIds } — promote for real.
router.post("/run", async (req, res) => {
  const data = promoteSchema.parse(req.body);
  const { run, summary, createdCount } = await runPromotion(data.fromYear, data.repeatIds, req.user!._id);
  let message = `Done: ${summary.promoted} promoted, ${summary.repeated} repeating, ${summary.graduated} graduated.`;
  if (createdCount > 0) message += ` Created ${createdCount} class${createdCount === 1 ? "" : "es"} for ${run.toYear}.`;
  res.status(201).json({ message, runId: String(run._id) });
});

// GET /api/promotion/runs — the log, newest first.
router.get("/runs", async (req, res) => {
  const runs = (await PromotionRun.find()
    .sort({ createdAt: -1 })
    .populate(personFor(req.user, "runBy"))
    .populate(personFor(req.user, "undoneBy"))
    .lean()) as unknown as RunRecord[];
  const latestId = await latestRunId();
  res.json({ runs: runs.map((r) => runView(r, latestId)) });
});

// GET /api/promotion/runs/:id — one run with every student's line.
router.get("/runs/:id", async (req, res) => {
  const run = (await PromotionRun.findById(req.params.id)
    .populate(personFor(req.user, "runBy"))
    .populate(personFor(req.user, "undoneBy"))
    .lean()
    .catch(() => null)) as unknown as RunRecord | null;
  if (!run) throw new ApiError(404, "Promotion not found.");

  res.json({
    run: runView(run, await latestRunId()),
    entries: run.entries.map((e) => ({
      studentId: String(e.student),
      admissionNo: e.admissionNo,
      name: e.name,
      action: e.action,
      fromClassName: e.fromClassName,
      toClassName: e.toClassName,
      loginDeactivated: e.loginDeactivated,
    })),
  });
});

// POST /api/promotion/runs/:id/undo — put everyone back.
// Undoing a whole year's promotion is risky, so only the super admin can do it.
router.post("/runs/:id/undo", requireSuperAdmin, async (req, res) => {
  const message = await undoPromotion(req.params.id, req.user!._id);
  res.json({ message });
});

export default router;
