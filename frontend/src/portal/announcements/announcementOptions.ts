// Helpers for the announcement form: the formatting toolbar's text changes, and file uploads.
import { uploadFile } from "../../api/client";
import type { AnnouncementAttachment } from "../../api/types";
import type { User } from "../../auth/authContext";
import { BULLET_LINE, HEADING_LINE, NUMBER_LINE } from "../../utils/formatText";
import { shrinkPhoto } from "../site/siteOptions";

export const MAX_ATTACHMENTS = 5; // same as the backend

// Admins and the principal may post to anyone; other teachers to staff and students only
// (mirrors isPrincipal() in the backend's middleware/auth.ts).
export function canAnnounceToEveryone(user: User | null) {
  if (!user) return false;
  return user.role === "admin" || (user.role === "staff" && (user.position ?? "").trim().toLowerCase() === "principal");
}
export const ATTACHMENT_TYPES = "image/jpeg,image/png,image/webp,image/gif,application/pdf";

// The text after a toolbar button, and what to select afterwards.
export type TextChange = { text: string; start: number; end: number };

// Bold / italic: put the mark on both sides of the selection (or of a placeholder word).
export function wrapSelection(text: string, start: number, end: number, mark: string, placeholder: string): TextChange {
  const inner = text.slice(start, end) || placeholder;
  const before = text.slice(0, start);
  const after = text.slice(end);
  return {
    text: before + mark + inner + mark + after,
    start: start + mark.length,
    end: start + mark.length + inner.length,
  };
}

type LineKind = "heading" | "bullets" | "numbers";
const LINE_PATTERNS = { heading: HEADING_LINE, bullets: BULLET_LINE, numbers: NUMBER_LINE };
const ANY_MARK = /^(#{1,3}|[-*]|\d+[.)])\s+/;

// Heading / lists: change every line the selection touches. Pressing the same button again
// on lines that already have that mark takes it off.
export function markLines(text: string, start: number, end: number, kind: LineKind): TextChange {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;

  const lines = text.slice(lineStart, lineEnd).split("\n");
  const filled = lines.filter((line) => line.trim());
  const alreadyMarked = filled.length > 0 && filled.every((line) => LINE_PATTERNS[kind].test(line.trim()));

  let number = 0;
  const changed = lines.map((line) => {
    if (!line.trim()) return line;
    const plain = line.trim().replace(ANY_MARK, "");
    if (alreadyMarked) return plain;
    number += 1;
    if (kind === "heading") return `## ${plain}`;
    if (kind === "bullets") return `- ${plain}`;
    return `${number}. ${plain}`;
  });

  const middle = changed.join("\n");
  return { text: text.slice(0, lineStart) + middle + text.slice(lineEnd), start: lineStart, end: lineStart + middle.length };
}

// Link: [selected text](address). An address typed without "https://" gets it added;
// an email address becomes a mailto: link.
export function insertLink(text: string, start: number, end: number, address: string): TextChange {
  let href = address.trim();
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(href)) href = `mailto:${href}`;
  else if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(href)) href = `https://${href}`;
  // Spaces and ")" would end the link early.
  href = href.replace(/ /g, "%20").replace(/\)/g, "%29");

  const label = text.slice(start, end).trim() || "link text";
  const link = `[${label}](${href})`;
  return {
    text: text.slice(0, start) + link + text.slice(end),
    start: start + 1,
    end: start + 1 + label.length,
  };
}

// Uploads one picture or PDF for an announcement. Big photos are shrunk first, as for the website.
export async function uploadAttachment(file: File) {
  const body = await shrinkPhoto(file).catch(() => file);
  const name = body.type === file.type ? file.name : file.name.replace(/\.\w+$/, "") + ".jpg";
  const res = await uploadFile<{ file: AnnouncementAttachment }>(
    `/announcements/files?name=${encodeURIComponent(name)}`,
    body,
  );
  return res.file;
}
