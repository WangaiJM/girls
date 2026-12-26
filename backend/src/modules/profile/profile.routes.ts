// My Profile: everyone can change their own phone number and passport photo.
// Name, email, admission number and role stay with the admins (they are logins and on records).
// Students' photos can also be set by her parents and by admins, from her record.
// Photos are private: only logged-in people who may see that person get the picture.
import express, { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import { isSuperAdmin, requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { looksLike } from "../site/media.model.js";
import { Student } from "../students/student.model.js";
import { publicUser, User, type UserDoc } from "../users/user.model.js";
import { deletePhotoIfUnused, MAX_PROFILE_PHOTO_BYTES, ProfilePhoto } from "./profilePhoto.model.js";

const router = Router();
router.use(requireAuth);

const profileSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30, "The phone number is too long.")
    .regex(/^[0-9+\s()-]*$/, "A phone number may contain only digits, spaces, + ( ) and -."),
});

// The photo arrives as the raw body (a JPG made by the browser). Returns the saved photo's id.
async function savePhoto(body: unknown, contentType: string | undefined, user: UserDoc) {
  if (!Buffer.isBuffer(body) || contentType !== "image/jpeg") throw new ApiError(400, "Upload the photo as a JPG.");
  if (body.length > MAX_PROFILE_PHOTO_BYTES) throw new ApiError(400, "The photo is too big (at most 300 KB).");
  if (!looksLike("image/jpeg", body)) throw new ApiError(400, "This file doesn't look like a photo.");
  const photo = await ProfilePhoto.create({
    mimeType: "image/jpeg",
    size: body.length,
    data: Buffer.from(body),
    uploadedBy: user._id,
  });
  return photo._id;
}

const readPhoto = express.raw({ type: "image/jpeg", limit: MAX_PROFILE_PHOTO_BYTES });

// Sets (or with null removes) a student's photo, on her record and on her login if she has one.
async function setStudentPhoto(student: { _id: Types.ObjectId; user?: Types.ObjectId | null; photo?: Types.ObjectId | null }, photo: Types.ObjectId | null) {
  const login = student.user ? await User.findById(student.user).select("photo") : null;
  const oldPhotos = [student.photo, login?.photo]; // normally the same photo
  const change = photo ? { $set: { photo } } : { $unset: { photo: 1 } };
  await Student.updateOne({ _id: student._id }, change);
  if (login) await User.updateOne({ _id: login._id }, change);
  for (const old of oldPhotos) await deletePhotoIfUnused(old);
}

// Who may change a student's photo: admins, her parents, and the student herself.
async function findStudentForPhoto(id: unknown, user: UserDoc) {
  const student = await Student.findById(id).catch(() => null);
  if (!student) throw new ApiError(404, "Student not found.");
  const me = String(user._id);
  const allowed =
    user.role === "admin" ||
    (user.role === "parent" && student.parents.some((p) => String(p) === me)) ||
    (user.role === "student" && String(student.user) === me);
  if (!allowed) throw new ApiError(403, "You can't change this student's photo.");
  return student;
}

// ---------- My profile ----------

// PATCH /api/profile { phone } — an empty phone removes it.
router.patch("/", async (req, res) => {
  const { phone } = profileSchema.parse(req.body);
  const user = req.user!;
  user.set("phone", phone || undefined);
  await user.save();
  res.json({ user: publicUser(user) });
});

// POST /api/profile/photo — raw JPG body. A student's photo also goes on her school record.
router.post("/photo", readPhoto, async (req, res) => {
  const user = req.user!;
  const photo = await savePhoto(req.body, req.get("Content-Type"), user);
  const student = user.role === "student" ? await Student.findOne({ user: user._id }) : null;
  const old = user.photo;
  if (student) {
    await setStudentPhoto(student, photo);
  } else {
    await User.updateOne({ _id: user._id }, { $set: { photo } });
    await deletePhotoIfUnused(old);
  }
  const fresh = (await User.findById(user._id))!;
  res.json({ user: publicUser(fresh) });
});

router.delete("/photo", async (req, res) => {
  const user = req.user!;
  const student = user.role === "student" ? await Student.findOne({ user: user._id }) : null;
  if (student) {
    await setStudentPhoto(student, null);
  } else {
    await User.updateOne({ _id: user._id }, { $unset: { photo: 1 } });
    await deletePhotoIfUnused(user.photo);
  }
  const fresh = (await User.findById(user._id))!;
  res.json({ user: publicUser(fresh) });
});

// ---------- A student's photo (admins, her parents, herself) ----------

router.post("/students/:id/photo", readPhoto, async (req, res) => {
  const student = await findStudentForPhoto(req.params.id, req.user!);
  const photo = await savePhoto(req.body, req.get("Content-Type"), req.user!);
  await setStudentPhoto(student, photo);
  res.json({ photo: String(photo) });
});

router.delete("/students/:id/photo", async (req, res) => {
  const student = await findStudentForPhoto(req.params.id, req.user!);
  await setStudentPhoto(student, null);
  res.json({ message: "Photo removed." });
});

// ---------- Showing a photo ----------

// GET /api/profile/photos/:id — staff and admins see every photo; others see their own,
// and students and parents see the photos of her / their daughters' records.
router.get("/photos/:id", async (req, res) => {
  const photo = await ProfilePhoto.findById(req.params.id).catch(() => null);
  if (!photo) throw new ApiError(404, "Photo not found.");

  const user = req.user!;
  // To everyone else the super admin doesn't exist (see users/hiddenUsers.ts).
  if (!isSuperAdmin(user) && (await User.exists({ photo: photo._id, isSuperAdmin: true }))) throw new ApiError(404, "Photo not found.");
  const isStaff = user.role === "admin" || user.role === "staff";
  const isOwn = String(user.photo) === String(photo._id);
  const isFamily =
    !isStaff &&
    !isOwn &&
    Boolean(await Student.exists({ photo: photo._id, $or: [{ user: user._id }, { parents: user._id }] }));
  if (!isStaff && !isOwn && !isFamily) throw new ApiError(403, "You can't see this photo.");

  // A changed photo gets a new id, so the browser may keep this one for a day.
  res.set("Cache-Control", "private, max-age=86400");
  res.type(photo.mimeType).send(photo.data);
});

export default router;
