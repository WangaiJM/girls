// Helpers for the Website pages in the portal.
import { uploadFile } from "../../api/client";
import type { MediaFile } from "../../api/types";
import { sitePages } from "../../siteContent/sitePages";

export const IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/gif";
export const PDF_TYPE = "application/pdf";

export function isImage(file: MediaFile) {
  return file.mimeType.startsWith("image/");
}

export function pageTitle(id: string) {
  return sitePages.find((p) => p.id === id)?.title ?? id;
}

export { formatSize } from "../../utils/files";

// Phone photos are often 4–8 MB, which makes the website slow. Large JPG and WebP photos are
// shrunk to at most 1600 pixels wide before upload, the size of the site's own photos.
// PNG and GIF are sent as they are (they may have see-through parts or animation).
const MAX_WIDTH = 1600;
const SHRINK_OVER_BYTES = 1024 * 1024;

// Also used for announcement attachments.
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/webp"].includes(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  if (bitmap.width <= MAX_WIDTH && file.size <= SHRINK_OVER_BYTES) return file;

  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  // Keep the original if the browser can't make a smaller copy.
  return blob && blob.size < file.size ? blob : file;
}

// Uploads one picture or PDF and returns it as the media library lists it.
export async function uploadMedia(file: File) {
  const body = await shrinkPhoto(file).catch(() => file);
  // A shrunk photo is always a JPG, so give it a matching name.
  const name = body.type === file.type ? file.name : file.name.replace(/\.\w+$/, "") + ".jpg";
  const res = await uploadFile<{ media: MediaFile }>(`/media?name=${encodeURIComponent(name)}`, body);
  return res.media;
}
