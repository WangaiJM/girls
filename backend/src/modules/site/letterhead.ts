// The letterhead at the top of printouts and PDF report cards. Admins choose it on
// Website Pages → Header & Footer (field `letterhead` of site page "site"); until they do,
// the fixed image is used: the website's own copy for printouts, and
// backend/assets/letterhead.jpg (git-ignored, like the other school images) for the PDFs.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ApiError } from "../../utils/ApiError.js";
import { Media } from "./media.model.js";
import { PageContent } from "./pageContent.model.js";

const LETTERHEAD_FILE = fileURLToPath(new URL("../../../assets/letterhead.jpg", import.meta.url));

// pdfkit can only draw JPG and PNG pictures, so the letterhead must be one of them.
const LETTERHEAD_TYPES = ["image/jpeg", "image/png"];

const mediaId = (value: unknown) => (typeof value === "string" && value.startsWith("media:") ? value.slice(6) : null);

// Checks a letterhead about to be saved on the site page.
export async function checkLetterhead(value: unknown) {
  const id = mediaId(value);
  if (!id) return; // the original picture, or none
  const media = await Media.findById(id).select("mimeType").lean().catch(() => null);
  if (!media || !LETTERHEAD_TYPES.includes(media.mimeType)) {
    throw new ApiError(400, "The letterhead must be a JPG or PNG picture, so it can go on the PDF report cards too.");
  }
}

// The letterhead picture's bytes for a PDF: the one the admins chose, else the fixed file,
// else null (the PDF then starts with the school's name in plain text).
export async function loadLetterhead(): Promise<Buffer | null> {
  const page = await PageContent.findOne({ page: "site" }).select("content").lean();
  const id = mediaId((page?.content as Record<string, unknown> | undefined)?.letterhead);
  if (id) {
    // Not .lean(): a lean document gives the bytes as a database Binary, not a Buffer.
    const media = await Media.findById(id).catch(() => null);
    if (media?.data && LETTERHEAD_TYPES.includes(media.mimeType)) return media.data;
  }
  return existsSync(LETTERHEAD_FILE) ? readFileSync(LETTERHEAD_FILE) : null;
}
