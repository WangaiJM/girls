// Helpers for the Principal's Email page: names of people, reply and forward texts, attachments.
import type { MailAddress, MailMessage } from "../../api/types";
import { formatDateTime } from "../../utils/date";

export const personName = (person?: MailAddress) => (person ? person.name || person.address : "");

export const peopleNames = (people: MailAddress[]) => people.map(personName).join(", ");

// "Jane Wanjiku <jane@example.com>": the form the To and Cc boxes take.
export const addressLine = (people: MailAddress[]) =>
  people.map((person) => (person.name ? `${person.name.replace(/[<>,;"]/g, "")} <${person.address}>` : person.address)).join(", ");

// Today: the time; this year: day and month; older: the full date.
export function shortWhen(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const withPrefix = (prefix: string, subject: string) =>
  new RegExp(`^${prefix}:`, "i").test(subject.trim()) ? subject.trim() : `${prefix}: ${subject.trim()}`;

// The original email under a reply, each line starting with "> ".
function quoted(message: MailMessage) {
  const lines = (message.text || "").trim().split(/\r?\n/).map((line) => `> ${line}`);
  return `\n\nOn ${formatDateTime(message.date)}, ${addressLine(message.from)} wrote:\n${lines.join("\n")}`;
}

export type Draft = {
  to: string;
  cc: string;
  subject: string;
  text: string;
  replyTo?: { folder: string; uid: number };
  forward?: { folder: string; uid: number; files: string[] }; // the original's attachments go along
  contactMessageId?: string; // a reply to a Website Messages message (marked answered once sent)
};

// A reply to a message from the website's Contact page, with the message quoted below.
export function contactReplyDraft(message: { _id: string; firstName: string; lastName: string; email: string; subject: string; message: string; createdAt: string }): Draft {
  const when = new Date(message.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const quoted = message.message.split("\n").map((line) => `> ${line}`).join("\n");
  return {
    to: message.email,
    cc: "",
    subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`,
    text: `Dear ${message.firstName},\n\n\n\nOn ${when}, ${message.firstName} ${message.lastName} wrote through the school website:\n${quoted}`,
    contactMessageId: message._id,
  };
}

export const emptyDraft = (): Draft => ({ to: "", cc: "", subject: "", text: "" });

// Reply all: everyone on the email except the mailbox itself.
export function replyDraft(message: MailMessage, all: boolean, ownAddress: string): Draft {
  const sender = message.replyTo.length ? message.replyTo : message.from;
  const others = [...message.to, ...message.cc].filter(
    (person) => person.address.toLowerCase() !== ownAddress && !sender.some((s) => s.address.toLowerCase() === person.address.toLowerCase()),
  );
  return {
    to: addressLine(sender),
    cc: all ? addressLine(others) : "",
    subject: withPrefix("Re", message.subject),
    text: quoted(message),
    replyTo: { folder: message.folder, uid: message.uid },
  };
}

export function forwardDraft(message: MailMessage): Draft {
  const header = [
    "---------- Forwarded message ----------",
    `From: ${addressLine(message.from)}`,
    `Date: ${formatDateTime(message.date)}`,
    `Subject: ${message.subject}`,
    `To: ${addressLine(message.to)}`,
  ].join("\n");
  return {
    to: "",
    cc: "",
    subject: withPrefix("Fwd", message.subject),
    text: `\n\n${header}\n\n${message.text.trim()}`,
    forward: { folder: message.folder, uid: message.uid, files: message.attachments.map((file) => file.filename) },
  };
}

// The email's HTML for a sandboxed frame. Links open in a new tab. Pictures from the internet are
// blocked until "Show pictures" is pressed, because loading them tells the sender the email was opened.
export function frameDocument(html: string, showPictures: boolean) {
  const pictures = showPictures ? "img-src data: https: http:;" : "img-src data:;";
  return (
    `<!DOCTYPE html><html><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; ${pictures} font-src data:;">` +
    `<base target="_blank"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#333;margin:12px;word-wrap:break-word;}img{max-width:100%;height:auto;}</style>` +
    `</head><body>${html}</body></html>`
  );
}

export const hasRemotePictures = (html: string) => /<img[^>]+src=["']?https?:/i.test(html) || /url\(\s*["']?https?:/i.test(html);

export const MAX_ATTACHMENTS_BYTES = 10 * 1024 * 1024;

// A file as base64 (without the "data:…;base64," start), for the JSON body of /mailbox/send.
export function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}
