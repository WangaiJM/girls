// Uploaded pictures and PDFs for the website. Anyone can view a file (the public pages show them);
// only admins can list, upload or delete them.
import express, { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { looksLike, MAX_IMAGE_BYTES, MAX_PDF_BYTES, Media, MEDIA_TYPES } from "./media.model.js";
import { mediaUsage } from "./pageContent.model.js";
import { personFor } from "../users/hiddenUsers.js";

const router = Router();

type MediaRecord = {
  _id: unknown;
  name: string;
  mimeType: string;
  size: number;
  createdAt?: Date;
  uploadedBy?: { firstName?: string; lastName?: string } | null;
};

function mediaView(m: MediaRecord, usedOn: string[] = []) {
  return {
    id: String(m._id),
    name: m.name,
    mimeType: m.mimeType,
    size: m.size,
    createdAt: m.createdAt,
    uploadedByName: m.uploadedBy?.firstName ? `${m.uploadedBy.firstName} ${m.uploadedBy.lastName}` : undefined,
    usedOn,
  };
}

// ---------- Public ----------

// GET /api/media/:id — the file itself, for <img> and download links.
router.get("/:id", async (req, res) => {
  const file = await Media.findById(req.params.id).catch(() => null);
  if (!file) throw new ApiError(404, "File not found.");
  // A file never changes once uploaded (a new upload gets a new id), so browsers may keep it.
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  // The website may run on a different address from the API; let it show these files.
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.set("Content-Disposition", `inline; filename="${file.name.replace(/[^\w .-]/g, "_")}"`);
  res.type(file.mimeType).send(file.data);
});

// ---------- Admins ----------

// GET /api/media — every uploaded file (without its contents), newest first, with the pages using it.
router.get("/", requireAuth, requireRole("admin"), async (req, res) => {
  const files = (await Media.find()
    .select("-data")
    .sort({ createdAt: -1 })
    .populate(personFor(req.user, "uploadedBy"))
    .lean()) as unknown as MediaRecord[];
  const usage = await mediaUsage();
  res.json({ media: files.map((m) => mediaView(m, usage.get(String(m._id)))) });
});

// POST /api/media?name=photo.jpg — the request body is the file itself, sent with its Content-Type.
const nameSchema = z.object({ name: z.string("The file needs a name").trim().min(1, "The file needs a name").max(150) });

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  express.raw({ type: [...MEDIA_TYPES], limit: MAX_PDF_BYTES }),
  async (req, res) => {
    const { name } = nameSchema.parse(req.query);
    const mimeType = MEDIA_TYPES.find((t) => t === req.get("Content-Type"));
    // express.raw only reads the allowed types; anything else leaves no file here.
    if (!Buffer.isBuffer(req.body) || !mimeType) {
      throw new ApiError(400, "Upload a JPG, PNG, WebP or GIF picture, or a PDF.");
    }
    const data = req.body as Buffer;
    if (data.length === 0) throw new ApiError(400, "The file is empty.");
    const isImage = mimeType.startsWith("image/");
    if (isImage && data.length > MAX_IMAGE_BYTES) throw new ApiError(400, "Pictures can be at most 5 MB.");
    if (!looksLike(mimeType, data)) throw new ApiError(400, "This file doesn't look like the type its name says.");

    const file = await Media.create({ name, mimeType, size: data.length, data, uploadedBy: req.user!._id });
    res.status(201).json({ media: mediaView(file.toObject() as unknown as MediaRecord), message: "File uploaded." });
  },
);

// DELETE /api/media/:id — refused while a page (or its kept previous version) uses the file.
router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const file = await Media.findById(req.params.id).select("-data").catch(() => null);
  if (!file) throw new ApiError(404, "File not found.");
  const usedOn = (await mediaUsage()).get(file.id) ?? [];
  if (usedOn.length > 0) {
    throw new ApiError(
      400,
      `This file is used on: ${usedOn.join(", ")} (now, or in the version kept for undo). Replace it there first.`,
    );
  }
  await file.deleteOne();
  res.json({ message: "File deleted." });
});

export default router;
