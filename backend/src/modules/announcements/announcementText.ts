// Turns an announcement's formatted text into plain paragraphs for its email.
// The marks are the ones the portal's toolbar adds (see frontend/src/utils/formatText.ts):
// **bold**, *italic*, "## " headings, "- " or "1. " list lines, and [text](link).

function plainLine(line: string) {
  return line
    .replace(/^\s*#{1,3}\s+/, "") // heading
    .replace(/^\s*[-*]\s+/, "• ") // bullet (before italics, so "* item" isn't read as italic)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, "$1 ($2)") // link: keep the address so it can be copied
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(\S(?:.*?\S)?)\*/g, "$1")
    .trimEnd();
}

// A blank line starts a new paragraph; single line breaks are kept.
export function emailParagraphs(body: string) {
  return body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.split("\n").map(plainLine).join("\n").trim())
    .filter(Boolean);
}

function sizeText(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// The attachments are named in the email but not sent with it: a mailing to every parent
// would multiply each file hundreds of times. They open in the portal.
export function attachmentLines(attachments: { name: string; mimeType: string; size: number }[] = []) {
  if (attachments.length === 0) return [];
  const list = attachments
    .map((a) => `• ${a.name} (${a.mimeType === "application/pdf" ? "PDF" : "picture"}, ${sizeText(a.size)})`)
    .join("\n");
  const label =
    attachments.length === 1
      ? "There is 1 attachment. Open the announcement in the portal to see it:"
      : `There are ${attachments.length} attachments. Open the announcement in the portal to see them:`;
  return [`${label}\n${list}`];
}
