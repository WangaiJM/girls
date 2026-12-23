// Helpers for the Gallery pages in the portal: shrinking photos and uploading them.
import { ApiRequestError, uploadFile } from "../../api/client";
import type { GalleryPhoto } from "../../api/types";

export const GALLERY_TYPES = "image/jpeg,image/png,image/webp";

// The same sizes as the import script (backend/scripts/import-gallery.ts).
const PHOTO_WIDTH = 1600;
const THUMB_WIDTH = 600;

// Draws the photo at most `maxWidth` pixels wide and returns it as a JPG. createImageBitmap
// turns phone photos the right way up. A white background replaces see-through parts of a PNG.
async function resize(bitmap: ImageBitmap, maxWidth: number, quality: number) {
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't prepare photos for upload.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("This browser can't prepare photos for upload.");
  return { blob, width: canvas.width, height: canvas.height };
}

// Uploads one photo to an album: a copy at most 1600 pixels wide plus a small thumbnail,
// sent together (thumbnail first; the server splits them at `thumbBytes`).
export async function uploadGalleryPhoto(albumId: string, file: File, caption = "") {
  if (!GALLERY_TYPES.split(",").includes(file.type)) {
    throw new ApiRequestError(400, "Only JPG, PNG and WebP photos can be added.");
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ApiRequestError(400, "This photo can't be opened.");
  });
  const photo = await resize(bitmap, PHOTO_WIDTH, 0.82);
  const thumb = await resize(bitmap, THUMB_WIDTH, 0.75);
  bitmap.close();

  const query = new URLSearchParams({
    thumbBytes: String(thumb.blob.size),
    width: String(photo.width),
    height: String(photo.height),
    caption,
  });
  const body = new Blob([thumb.blob, photo.blob], { type: "image/jpeg" });
  const res = await uploadFile<{ photo: GalleryPhoto }>(`/gallery/albums/${albumId}/photos?${query}`, body);
  return res.photo;
}

// Moves one item in a list up (-1) or down (+1).
// Drag and drop: take the item at `from` out and put it in at `to` (the others shift up or down).
export function moveItemTo<T>(list: T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export function moveItem<T>(list: T[], index: number, step: -1 | 1) {
  const target = index + step;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
