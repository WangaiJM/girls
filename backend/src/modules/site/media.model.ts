import { Schema, model } from "mongoose";

// Pictures and PDFs uploaded for the website (banners, the principal's photo, admission forms).
// The file itself is kept in the database, so it moves and is backed up with the rest of the data,
// whichever host the API ends up on. Pages refer to a file as "media:<id>".
export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

const mediaSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    mimeType: { type: String, enum: MEDIA_TYPES, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export const Media = model("Media", mediaSchema, "media");

// Checks the first bytes of the file really match its type, so a renamed file
// (e.g. a web page called photo.jpg) can't be uploaded and served as something else.
export function looksLike(mimeType: string, data: Buffer) {
  const start = data.subarray(0, 12);
  switch (mimeType) {
    case "image/jpeg":
      return start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
    case "image/png":
      return start.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case "image/gif":
      return start.subarray(0, 4).toString("latin1") === "GIF8";
    case "image/webp":
      return start.subarray(0, 4).toString("latin1") === "RIFF" && start.subarray(8, 12).toString("latin1") === "WEBP";
    case "application/pdf":
      return start.subarray(0, 4).toString("latin1") === "%PDF";
    default:
      return false;
  }
}
