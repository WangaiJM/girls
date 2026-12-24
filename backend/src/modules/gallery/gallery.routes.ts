// The website's photo gallery. Visitors see published albums and their photos;
// admins create albums, upload photos (with captions and order) and publish them.
import express, { Router } from "express";
import { z } from "zod";
import { optionalUser, requireAuth, requireRole } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { looksLike } from "../site/media.model.js";
import type { UserDoc } from "../users/user.model.js";
import {
  GALLERY_PHOTO_TYPES,
  GalleryAlbum,
  GalleryPhoto,
  MAX_GALLERY_PHOTO_BYTES,
  MAX_GALLERY_THUMB_BYTES,
} from "./gallery.model.js";

const router = Router();
const adminOnly = [requireAuth, requireRole("admin")];

type AlbumRecord = {
  _id: unknown;
  title: string;
  description?: string;
  date: string;
  published: boolean;
  cover?: unknown;
  createdAt?: Date;
};

// Photo counts and cover photos for a list of albums. An album without a chosen cover
// uses its first photo.
async function albumSummaries(albums: AlbumRecord[]) {
  const ids = albums.map((a) => a._id);
  const counts = await GalleryPhoto.aggregate<{ _id: unknown; count: number; first: unknown }>([
    { $match: { album: { $in: ids } } },
    { $sort: { order: 1, createdAt: 1 } },
    { $group: { _id: "$album", count: { $sum: 1 }, first: { $first: "$_id" } } },
  ]);
  return albums.map((album) => {
    const row = counts.find((c) => String(c._id) === String(album._id));
    const cover = album.cover ?? row?.first;
    return {
      id: String(album._id),
      title: album.title,
      description: album.description ?? "",
      date: album.date,
      published: album.published,
      photoCount: row?.count ?? 0,
      coverId: cover ? String(cover) : undefined,
      createdAt: album.createdAt,
    };
  });
}

function photoView(photo: { _id: unknown; caption?: string; width: number; height: number; size: number }) {
  return { id: String(photo._id), caption: photo.caption ?? "", width: photo.width, height: photo.height, size: photo.size };
}

// Draft albums (and their photos) are only for admins.
async function findAlbum(id: unknown, user: UserDoc | null) {
  const album = await GalleryAlbum.findById(id).catch(() => null);
  if (!album || (!album.published && user?.role !== "admin")) throw new ApiError(404, "Album not found.");
  return album;
}

// ---------- Public ----------

// GET /api/gallery/albums — published albums, newest first.
router.get("/albums", async (_req, res) => {
  const albums = (await GalleryAlbum.find({ published: true }).sort({ date: -1, createdAt: -1 }).lean()) as AlbumRecord[];
  // Albums with no photos yet are left off the website.
  const summaries = await albumSummaries(albums);
  res.json({ albums: summaries.filter((a) => a.photoCount > 0) });
});

// GET /api/gallery/albums/:id — one album and its photos, in order.
router.get("/albums/:id", async (req, res) => {
  const album = await findAlbum(req.params.id, await optionalUser(req));
  const photos = await GalleryPhoto.find({ album: album._id })
    .select("caption width height size")
    .sort({ order: 1, createdAt: 1 })
    .lean();
  const [summary] = await albumSummaries([album.toObject() as AlbumRecord]);
  res.json({ album: summary, photos: photos.map(photoView) });
});

// GET /api/gallery/photos/:id — the photo; ?size=thumb for the small copy used in grids.
router.get("/photos/:id", async (req, res) => {
  const thumb = req.query.size === "thumb";
  const photo = await GalleryPhoto.findById(req.params.id)
    .select(thumb ? "album mimeType thumb" : "album mimeType data")
    .catch(() => null);
  if (!photo) throw new ApiError(404, "Photo not found.");
  const album = await findAlbum(photo.album, await optionalUser(req));

  // A photo never changes (a new upload gets a new id), but unpublishing an album should
  // hide it again, so browsers keep published photos for a day and drafts not at all.
  res.set("Cache-Control", album.published ? "public, max-age=86400" : "private, no-store");
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.type(photo.mimeType).send(thumb ? photo.thumb : photo.data);
});

// ---------- Admins ----------

// GET /api/gallery/manage — every album, drafts included.
router.get("/manage", ...adminOnly, async (_req, res) => {
  const albums = (await GalleryAlbum.find().sort({ date: -1, createdAt: -1 }).lean()) as AlbumRecord[];
  res.json({ albums: await albumSummaries(albums) });
});

const albumTitle = z.string().trim().min(2, "Give the album a title").max(120);
const albumDescription = z.string().trim().max(1000);
const albumDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the album's date");

const newAlbumSchema = z.object({
  title: albumTitle,
  description: albumDescription.default(""),
  date: albumDate,
});

// No defaults here: an edit changes only the fields it sends.
const albumEditSchema = z.object({
  title: albumTitle.optional(),
  description: albumDescription.optional(),
  date: albumDate.optional(),
  published: z.boolean().optional(),
  // A photo of this album to show on the album list, or null for its first photo
  cover: z.string().nullable().optional(),
});

router.post("/albums", ...adminOnly, async (req, res) => {
  // A new album has no photos yet, so it always starts as a draft.
  const data = newAlbumSchema.parse(req.body);
  const album = await GalleryAlbum.create({ ...data, published: false });
  const [summary] = await albumSummaries([album.toObject() as AlbumRecord]);
  res.status(201).json({ album: summary, message: "Album created. Add photos, then publish it." });
});

router.patch("/albums/:id", ...adminOnly, async (req, res) => {
  const data = albumEditSchema.parse(req.body);
  const album = await GalleryAlbum.findById(req.params.id).catch(() => null);
  if (!album) throw new ApiError(404, "Album not found.");

  if (data.title !== undefined) album.title = data.title;
  if (data.description !== undefined) album.description = data.description;
  if (data.date !== undefined) album.date = data.date;
  if (data.published !== undefined) album.published = data.published;
  if (data.cover === null) album.set("cover", undefined);
  if (data.cover) {
    const inAlbum = await GalleryPhoto.exists({ _id: data.cover, album: album._id }).catch(() => null);
    if (!inAlbum) throw new ApiError(400, "The cover must be one of this album's photos.");
    album.set("cover", data.cover);
  }
  if (album.published && !(await GalleryPhoto.exists({ album: album._id }))) {
    throw new ApiError(400, "Add at least one photo before publishing the album.");
  }

  await album.save();
  const [summary] = await albumSummaries([album.toObject() as AlbumRecord]);
  res.json({ album: summary, message: "Album saved." });
});

// Deleting an album deletes its photos too.
router.delete("/albums/:id", ...adminOnly, async (req, res) => {
  const album = await GalleryAlbum.findById(req.params.id).catch(() => null);
  if (!album) throw new ApiError(404, "Album not found.");
  const { deletedCount } = await GalleryPhoto.deleteMany({ album: album._id });
  await album.deleteOne();
  res.json({ message: `Album deleted, with its ${deletedCount} photo${deletedCount === 1 ? "" : "s"}.` });
});

// POST /api/gallery/albums/:id/photos?thumbBytes=…&width=…&height=…&caption=…
// The body is the thumbnail followed straight away by the photo, both of the request's
// Content-Type; thumbBytes says where the thumbnail ends. One request keeps the two
// copies together: a photo can never be saved without its thumbnail.
const uploadSchema = z.object({
  thumbBytes: z.coerce.number().int().min(1).max(MAX_GALLERY_THUMB_BYTES, "The thumbnail is too big."),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
  caption: z.string().trim().max(300).default(""),
});

router.post(
  "/albums/:id/photos",
  ...adminOnly,
  express.raw({ type: [...GALLERY_PHOTO_TYPES], limit: MAX_GALLERY_PHOTO_BYTES + MAX_GALLERY_THUMB_BYTES }),
  async (req, res) => {
    const query = uploadSchema.parse(req.query);
    const album = await GalleryAlbum.findById(req.params.id).catch(() => null);
    if (!album) throw new ApiError(404, "Album not found.");

    const mimeType = GALLERY_PHOTO_TYPES.find((t) => t === req.get("Content-Type"));
    if (!Buffer.isBuffer(req.body) || !mimeType) throw new ApiError(400, "Upload a JPG, PNG or WebP photo.");
    const body = req.body as Buffer;
    if (body.length <= query.thumbBytes) throw new ApiError(400, "The photo is missing.");
    const thumb = body.subarray(0, query.thumbBytes);
    const data = body.subarray(query.thumbBytes);
    if (data.length > MAX_GALLERY_PHOTO_BYTES) throw new ApiError(400, "Photos can be at most 5 MB.");
    if (!looksLike(mimeType, data) || !looksLike(mimeType, thumb)) {
      throw new ApiError(400, "This file doesn't look like a photo.");
    }

    // New photos go to the end of the album.
    const last = await GalleryPhoto.findOne({ album: album._id }).sort({ order: -1 }).select("order");
    const photo = await GalleryPhoto.create({
      album: album._id,
      caption: query.caption,
      order: (last?.order ?? 0) + 1,
      width: query.width,
      height: query.height,
      mimeType,
      size: data.length,
      data: Buffer.from(data),
      thumb: Buffer.from(thumb),
      uploadedBy: req.user!._id,
    });
    res.status(201).json({ photo: photoView(photo) });
  },
);

router.patch("/photos/:id", ...adminOnly, async (req, res) => {
  const { caption } = z.object({ caption: z.string().trim().max(300) }).parse(req.body);
  const photo = await GalleryPhoto.findByIdAndUpdate(req.params.id, { caption }, { new: true })
    .select("caption width height size")
    .catch(() => null);
  if (!photo) throw new ApiError(404, "Photo not found.");
  res.json({ photo: photoView(photo), message: "Caption saved." });
});

// After a photo leaves an album (deleted or moved): a lost cover falls back to the album's
// first photo, and an album left with no photos is taken off the website.
// Returns true when the album was emptied.
async function afterPhotoLeft(albumId: unknown, photoId: unknown) {
  const coverFilter: Record<string, unknown> = { _id: albumId, cover: photoId };
  const inAlbum: Record<string, unknown> = { album: albumId };
  await GalleryAlbum.updateOne(coverFilter, { $unset: { cover: 1 } });
  if (await GalleryPhoto.exists(inAlbum)) return false;
  await GalleryAlbum.updateOne({ _id: albumId }, { published: false });
  return true;
}

router.delete("/photos/:id", ...adminOnly, async (req, res) => {
  const photo = await GalleryPhoto.findById(req.params.id).select("album").catch(() => null);
  if (!photo) throw new ApiError(404, "Photo not found.");
  await photo.deleteOne();
  await afterPhotoLeft(photo.album, photo._id);
  res.json({ message: "Photo deleted." });
});

// POST /api/gallery/photos/:id/move  { albumId } — moves a photo to the end of another album.
// Its caption goes with it. If the target album is published, the photo shows there at once.
router.post("/photos/:id/move", ...adminOnly, async (req, res) => {
  const { albumId } = z.object({ albumId: z.string().min(1, "Choose an album") }).parse(req.body);
  const photo = await GalleryPhoto.findById(req.params.id).select("album").catch(() => null);
  if (!photo) throw new ApiError(404, "Photo not found.");
  const target = await GalleryAlbum.findById(albumId).catch(() => null);
  if (!target) throw new ApiError(404, "That album no longer exists. Reload the page and try again.");
  if (String(target._id) === String(photo.album)) throw new ApiError(400, "The photo is already in that album.");

  const from = photo.album;
  const last = await GalleryPhoto.findOne({ album: target._id }).sort({ order: -1 }).select("order");
  await GalleryPhoto.updateOne({ _id: photo._id }, { album: target._id, order: (last?.order ?? 0) + 1 });
  const emptied = await afterPhotoLeft(from, photo._id);

  const fromAlbum = await GalleryAlbum.findById(from).select("title");
  res.locals.auditLabel = `From "${fromAlbum?.title ?? "?"}" to "${target.title}"`; // for the audit log
  res.json({
    message: `Photo moved to "${target.title}".${emptied ? " This album has no photos left, so it is now a draft." : ""}`,
  });
});

// PUT /api/gallery/albums/:id/order  { photoIds: [...] } — the album's photos in their new order.
router.put("/albums/:id/order", ...adminOnly, async (req, res) => {
  const { photoIds } = z.object({ photoIds: z.array(z.string()).max(1000) }).parse(req.body);
  const album = await GalleryAlbum.findById(req.params.id).catch(() => null);
  if (!album) throw new ApiError(404, "Album not found.");
  const current = await GalleryPhoto.find({ album: album._id }).select("_id");
  const same =
    photoIds.length === current.length && new Set(photoIds).size === photoIds.length &&
    photoIds.every((id) => current.some((p) => p.id === id));
  if (!same) throw new ApiError(400, "The album's photos have changed. Reload the page and try again.");

  await GalleryPhoto.bulkWrite(
    photoIds.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { order: index + 1 } } })),
  );
  res.json({ message: "Order saved." });
});

export default router;
