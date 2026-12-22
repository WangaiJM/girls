import { Schema, model } from "mongoose";

// The website's photo gallery: albums (e.g. "Sports Day 2026") holding photos.
// An album is hidden from the website until an admin publishes it, so photos can be
// uploaded and captioned first.
const galleryAlbumSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    date: { type: String, required: true }, // "YYYY-MM-DD", when the event took place; albums are listed newest first
    published: { type: Boolean, default: false },
    cover: { type: Schema.Types.ObjectId, ref: "GalleryPhoto" }, // empty = the album's first photo
  },
  { timestamps: true },
);

export const GalleryAlbum = model("GalleryAlbum", galleryAlbumSchema);

// One photo, kept in the database like the website's other pictures. The browser uploads two
// copies: the photo (shrunk to at most 1600 pixels wide) and a small thumbnail for the grids,
// so a visitor only downloads the big one when opening a photo.
export const GALLERY_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_GALLERY_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_GALLERY_THUMB_BYTES = 512 * 1024;

const galleryPhotoSchema = new Schema(
  {
    album: { type: Schema.Types.ObjectId, ref: "GalleryAlbum", required: true },
    caption: { type: String, trim: true, default: "" },
    order: { type: Number, default: 0 }, // position in the album, smallest first
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    mimeType: { type: String, enum: GALLERY_PHOTO_TYPES, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    thumb: { type: Buffer, required: true }, // same type as the photo
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
galleryPhotoSchema.index({ album: 1, order: 1 });

export const GalleryPhoto = model("GalleryPhoto", galleryPhotoSchema);
