import { Schema, model, type Types } from "mongoose";
import { Student } from "../students/student.model.js";
import { User } from "../users/user.model.js";

// A passport photo. The browser crops and shrinks it to a small JPG (about 420 × 540 pixels)
// before upload, so the bytes are kept in the database like the website's pictures.
// Users and student records point at it through their `photo` field.
export const MAX_PROFILE_PHOTO_BYTES = 300 * 1024;

const profilePhotoSchema = new Schema(
  {
    mimeType: { type: String, required: true }, // always image/jpeg today
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const ProfilePhoto = model("ProfilePhoto", profilePhotoSchema, "profilephotos");

// Deletes a photo once no user or student record points at it any more (after a replace,
// a remove, or a deleted account or record).
export async function deletePhotoIfUnused(id: Types.ObjectId | null | undefined) {
  if (!id) return;
  if ((await User.exists({ photo: id })) || (await Student.exists({ photo: id }))) return;
  await ProfilePhoto.deleteOne({ _id: id });
}
