// Simple formatting for text typed in the portal (announcements). The text is stored as typed,
// with a few marks the toolbar adds, and is never treated as HTML:
//   **bold**   *italic*   [link text](https://…)   bare https://… addresses become links
//   a line starting "## " is a heading, "- " a bullet point, "1. " a numbered point;
//   a blank line starts a new paragraph, a single line break stays a line break.
// The backend's announcementText.ts takes the same marks out for emails; keep the two in step.
import { safeHref } from "../siteContent/contentHelpers";

export type InlinePart =
  | { type: "text" | "bold" | "italic"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; lines: string[] }
  | { type: "bullets" | "numbers"; items: string[] };

export const HEADING_LINE = /^#{1,3}\s+(.*)$/;
export const BULLET_LINE = /^[-*]\s+(.*)$/;
export const NUMBER_LINE = /^\d+[.)]\s+(.*)$/;

// Splits the text into headings, paragraphs and lists.
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open = null as Block | null; // the block the next line may continue

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      open = null;
      continue;
    }
    const heading = HEADING_LINE.exec(line);
    const bullet = BULLET_LINE.exec(line);
    const number = NUMBER_LINE.exec(line);

    if (heading) {
      blocks.push({ type: "heading", text: heading[1] });
      open = null;
    } else if (bullet || number) {
      const type = bullet ? "bullets" : "numbers";
      const item = (bullet ?? number)![1];
      if (open?.type === type) {
        open.items.push(item);
      } else {
        open = { type, items: [item] };
        blocks.push(open);
      }
    } else if (open?.type === "paragraph") {
      open.lines.push(line);
    } else {
      open = { type: "paragraph", lines: [line] };
      blocks.push(open);
    }
  }
  return blocks;
}

// **bold**, *italic*, [text](address), or a bare web address (without a full stop or bracket after it).
const INLINE = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<]*[^\s<.,;:!?)\]'"])/g;

// Splits one line into plain, bold, italic and link pieces.
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: "text", text: text.slice(last, index) });
    const [whole, bold, italic, linkText, linkHref, bareUrl] = match;
    if (bold !== undefined) parts.push({ type: "bold", text: bold });
    else if (italic !== undefined) parts.push({ type: "italic", text: italic });
    else if (bareUrl !== undefined) parts.push({ type: "link", text: bareUrl, href: bareUrl });
    else {
      // Only ordinary links: a "javascript:" address is shown as plain text.
      const href = safeHref(linkHref);
      parts.push(href ? { type: "link", text: linkText, href } : { type: "text", text: whole });
    }
    last = index + whole.length;
  }
  if (last < text.length) parts.push({ type: "text", text: text.slice(last) });
  return parts;
}
