// Builds every school email in two versions: plain text, and simple HTML with the school's colours.
// The HTML uses tables and inline styles only, because email programs ignore style sheets.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";

// A list of "label: value" lines, e.g. a receipt's amount and date.
export type EmailDetails = [label: string, value: string][];

export type EmailContent = {
  greeting?: string; // e.g. "Dear Jane,"
  // Paragraphs in order. A "\n" inside a paragraph is a line break.
  paragraphs: (string | EmailDetails)[];
  // A button linking to a portal page, e.g. { label: "Open My Fees", path: "/portal/fees" }
  button?: { label: string; path: string };
};

const SCHOOL_NAME = "Petal Girls Senior School";
const SCHOOL_ADDRESS = "P.O. Box 659 - 20117 Naivasha";
const SCHOOL_PHONE = "+254 768 455 739";
// Dark enough that white text on it is easy to read.
const PINK = "#c2185b";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const htmlLines = (value: string) => escapeHtml(value).replace(/\n/g, "<br>");

function buttonUrl(path: string) {
  return env.FRONTEND_URL.replace(/\/$/, "") + path;
}

// The school crest travels inside each email as an attached picture (backend/assets/email-logo.png,
// made by "npm run images:shrink"), so it shows even before the website is online and in mail
// programs that block pictures from the web. The HTML points at it as "cid:…"; mailQueue.ts attaches it.
// Without the file, the website's copy is used instead (only works once FRONTEND_URL is public).
export const LOGO_CID = "school-logo@petalgirlsschool.ac.ke";
const LOGO_FILE = fileURLToPath(new URL("../../assets/email-logo.png", import.meta.url));
let logoBytes: Buffer | null | undefined;
export function emailLogo(): Buffer | null {
  if (logoBytes === undefined) logoBytes = existsSync(LOGO_FILE) ? readFileSync(LOGO_FILE) : null;
  return logoBytes;
}
const logoUrl = () => (emailLogo() ? `cid:${LOGO_CID}` : buttonUrl("/logo.png"));

export function buildEmail(content: EmailContent): { text: string; html: string } {
  return { text: buildText(content), html: buildHtml(content) };
}

function buildText(content: EmailContent) {
  const parts: string[] = [];
  if (content.greeting) parts.push(content.greeting);
  for (const paragraph of content.paragraphs) {
    parts.push(typeof paragraph === "string" ? paragraph : paragraph.map(([label, value]) => `${label}: ${value}`).join("\n"));
  }
  if (content.button) parts.push(`${content.button.label}: ${buttonUrl(content.button.path)}`);
  parts.push(`--\n${SCHOOL_NAME}\n${SCHOOL_ADDRESS}\nTel: ${SCHOOL_PHONE}`);
  return parts.join("\n\n");
}

function buildHtml(content: EmailContent) {
  const p = (inner: string) => `<p style="margin:0 0 16px;line-height:1.55;">${inner}</p>`;

  const body: string[] = [];
  if (content.greeting) body.push(p(htmlLines(content.greeting)));
  for (const paragraph of content.paragraphs) {
    if (typeof paragraph === "string") {
      body.push(p(htmlLines(paragraph)));
    } else {
      const rows = paragraph
        .map(
          ([label, value]) =>
            `<tr><td style="width:1%;padding:6px 24px 6px 0;color:#6b6b76;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td>` +
            `<td style="padding:6px 0;font-weight:bold;">${htmlLines(value)}</td></tr>`,
        )
        .join("");
      body.push(
        `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-top:1px solid #f1d8e1;border-bottom:1px solid #f1d8e1;width:100%;">${rows}</table>`,
      );
    }
  }
  if (content.button) {
    body.push(
      `<p style="margin:24px 0 8px;"><a href="${escapeHtml(buttonUrl(content.button.path))}" ` +
        `style="display:inline-block;background:${PINK};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">` +
        `${escapeHtml(content.button.label)}</a></p>`,
    );
  }

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${SCHOOL_NAME}</title></head>
<body style="margin:0;padding:0;background:#f6eef3;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6eef3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#333333;">
<tr><td style="padding:18px 28px;border-bottom:4px solid ${PINK};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px;vertical-align:middle;"><img src="${escapeHtml(logoUrl())}" width="64" height="64" alt="" style="display:block;border:0;width:64px;height:64px;"></td>
<td style="vertical-align:middle;">
<div style="font-size:21px;font-weight:bold;color:${PINK};">${SCHOOL_NAME}</div>
<div style="font-size:13px;color:#6b6b76;margin-top:2px;">With God We Triumph</div>
</td>
</tr></table>
</td></tr>
<tr><td style="padding:28px;">
${body.join("\n")}
</td></tr>
<tr><td style="padding:18px 28px;background:#fff8fa;border-top:1px solid #f1d8e1;font-size:13px;color:#6b6b76;line-height:1.5;">
${SCHOOL_NAME} · ${escapeHtml(SCHOOL_ADDRESS)}<br>Tel: ${SCHOOL_PHONE}<br>
Sent by the school portal.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
