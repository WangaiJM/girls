// The principal@ mailbox, read over IMAP and answered over SMTP. Nothing is copied into our database:
// every request opens a short IMAP connection, so the portal and webmail always show the same mail.
import { randomUUID } from "node:crypto";
import { ImapFlow, type MessageStructureObject } from "imapflow";
import { simpleParser, type AddressObject } from "mailparser";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { mailboxAddress, mailboxHost } from "./mailboxAccess.js";

export const PAGE_SIZE = 50;

type Address = { name: string; address: string };
export type OutgoingFile = { filename: string; contentType: string; content: Buffer };

// Opens a connection, runs `work`, and always logs out. Mail server errors become a readable 502.
async function withMailbox<T>(work: (client: ImapFlow) => Promise<T>): Promise<T> {
  const client = new ImapFlow({
    host: mailboxHost,
    port: 993,
    secure: true,
    auth: { user: mailboxAddress, pass: env.PRINCIPAL_MAIL_PASS },
    logger: false,
  });
  // Without this, a dropped connection would crash the server.
  client.on("error", (error: Error) => console.error("Principal mailbox connection error:", error.message));
  try {
    await client.connect();
  } catch (error) {
    const reason = (error as { responseText?: string }).responseText ?? (error as Error).message;
    throw new ApiError(502, `Could not open the mailbox: ${reason}`);
  }
  try {
    return await work(client);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

// Runs `work` with one folder open. A folder that doesn't exist answers 404.
function inFolder<T>(folder: string, work: (client: ImapFlow) => Promise<T>) {
  return withMailbox(async (client) => {
    const lock = await client.getMailboxLock(folder).catch(() => {
      throw new ApiError(404, "That folder doesn't exist.");
    });
    try {
      return await work(client);
    } finally {
      lock.release();
    }
  });
}

// Folders are shown by their own names (cPanel has both "Junk" and "spam"); the usual ones come first.
const FOLDER_ORDER = ["Inbox", "Sent", "Drafts", "Archive", "Junk", "Spam", "Trash"];

function folderLabel(folder: { path: string; name: string }) {
  if (folder.path.toUpperCase() === "INBOX") return "Inbox";
  return folder.name.charAt(0).toUpperCase() + folder.name.slice(1);
}

export function listFolders() {
  return withMailbox(async (client) => {
    const folders = await client.list({ statusQuery: { messages: true, unseen: true } });
    const rows = folders
      .filter((folder) => !folder.flags.has("\\Noselect"))
      .map((folder) => ({
        path: folder.path,
        label: folderLabel(folder),
        specialUse: folder.path.toUpperCase() === "INBOX" ? "\\Inbox" : folder.specialUse ?? "",
        messages: folder.status?.messages ?? 0,
        unseen: folder.status?.unseen ?? 0,
      }));
    const rank = (label: string) => (FOLDER_ORDER.includes(label) ? FOLDER_ORDER.indexOf(label) : FOLDER_ORDER.length);
    return rows.sort((a, b) => rank(a.label) - rank(b.label) || a.label.localeCompare(b.label));
  });
}

async function findFolder(client: ImapFlow, specialUse: string, fallbackName: string) {
  const folders = await client.list();
  const found =
    folders.find((folder) => folder.specialUse === specialUse) ??
    folders.find((folder) => folder.name.toLowerCase() === fallbackName.toLowerCase());
  if (found) return found.path;
  return (await client.mailboxCreate(fallbackName)).path;
}

const addresses = (list?: { name?: string; address?: string }[]): Address[] =>
  (list ?? []).map((item) => ({ name: item.name ?? "", address: item.address ?? "" }));

function hasAttachments(part?: MessageStructureObject): boolean {
  if (!part) return false;
  if (part.disposition === "attachment") return true;
  return (part.childNodes ?? []).some(hasAttachments);
}

// One page of a folder, newest first. With `q`, only emails whose sender, recipients or subject contain it.
export function listMessages(folder: string, page: number, q: string) {
  return inFolder(folder, async (client) => {
    const exists = client.mailbox ? client.mailbox.exists : 0;
    let uids: number[] = [];
    let total = exists;
    if (q) {
      const found = await client.search({ or: [{ subject: q }, { from: q }, { to: q }] }, { uid: true });
      const all = (found || []).sort((a, b) => b - a);
      total = all.length;
      uids = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    }

    // Without a search, sequence numbers give the newest emails directly (the last ones in the folder).
    const last = exists - (page - 1) * PAGE_SIZE;
    const range = q ? uids.join(",") : last >= 1 ? `${Math.max(1, last - PAGE_SIZE + 1)}:${last}` : "";
    const messages = [];
    if (range) {
      const query = { uid: true, envelope: true, flags: true, bodyStructure: true, internalDate: true, size: true };
      for await (const message of client.fetch(range, query, { uid: Boolean(q) })) {
        messages.push({
          uid: message.uid,
          subject: message.envelope?.subject ?? "",
          from: addresses(message.envelope?.from),
          to: addresses(message.envelope?.to),
          date: message.envelope?.date ?? message.internalDate,
          seen: message.flags?.has("\\Seen") ?? false,
          flagged: message.flags?.has("\\Flagged") ?? false,
          answered: message.flags?.has("\\Answered") ?? false,
          attachments: hasAttachments(message.bodyStructure),
          size: message.size ?? 0,
        });
      }
    }
    messages.sort((a, b) => b.uid - a.uid);
    return { messages, total, page, pageSize: PAGE_SIZE };
  });
}

async function readSource(client: ImapFlow, uid: number) {
  const message = await client.fetchOne(String(uid), { source: true, flags: true }, { uid: true });
  if (!message || !message.source) throw new ApiError(404, "That email is no longer in this folder.");
  return { mail: await simpleParser(message.source), flags: message.flags ?? new Set<string>() };
}

function addressList(value?: AddressObject | AddressObject[]): Address[] {
  const groups = Array.isArray(value) ? value : value ? [value] : [];
  return groups.flatMap((group) => addresses(group.value));
}

// One email in full. Opening it marks it read, as in webmail.
export function readMessage(folder: string, uid: number) {
  return inFolder(folder, async (client) => {
    const { mail, flags } = await readSource(client, uid);
    if (!flags.has("\\Seen")) await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
    return {
      uid,
      folder,
      subject: mail.subject ?? "",
      from: addressList(mail.from),
      to: addressList(mail.to),
      cc: addressList(mail.cc),
      replyTo: addressList(mail.replyTo),
      date: mail.date,
      text: mail.text ?? "",
      // Pictures sent inside the email ("cid:") are turned into data: addresses by the parser.
      html: typeof mail.html === "string" ? mail.html : "",
      messageId: mail.messageId ?? "",
      flagged: flags.has("\\Flagged"),
      attachments: mail.attachments
        .map((file, index) => ({ index, filename: file.filename ?? `attachment-${index + 1}`, contentType: file.contentType, size: file.size, related: file.related }))
        .filter((file) => !file.related), // pictures shown inside the email aren't listed again
    };
  });
}

export function readAttachment(folder: string, uid: number, index: number) {
  return inFolder(folder, async (client) => {
    const { mail } = await readSource(client, uid);
    const file = mail.attachments[index];
    if (!file) throw new ApiError(404, "That attachment doesn't exist.");
    return { filename: file.filename ?? `attachment-${index + 1}`, contentType: file.contentType, content: file.content };
  });
}

export function setFlags(folder: string, uid: number, changes: { seen?: boolean; flagged?: boolean }) {
  return inFolder(folder, async (client) => {
    for (const [flag, on] of [["\\Seen", changes.seen], ["\\Flagged", changes.flagged]] as const) {
      if (on === true) await client.messageFlagsAdd(String(uid), [flag], { uid: true });
      if (on === false) await client.messageFlagsRemove(String(uid), [flag], { uid: true });
    }
  });
}

// Moves an email to Trash; in Trash itself it is deleted for good.
export function trashMessage(folder: string, uid: number) {
  return withMailbox(async (client) => {
    const trash = await findFolder(client, "\\Trash", "Trash");
    const lock = await client.getMailboxLock(folder);
    try {
      if (folder === trash) {
        await client.messageDelete(String(uid), { uid: true });
        return "deleted" as const;
      }
      await client.messageMove(String(uid), trash, { uid: true });
      return "trashed" as const;
    } finally {
      lock.release();
    }
  });
}

// E.g. an email wrongly put in Junk, or one taken back out of Trash.
export function moveToInbox(folder: string, uid: number) {
  return inFolder(folder, async (client) => {
    await client.messageMove(String(uid), "INBOX", { uid: true });
  });
}

export type OutgoingEmail = {
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  files: OutgoingFile[];
  replyTo?: { folder: string; uid: number }; // the email being answered
  forward?: { folder: string; uid: number }; // the email being forwarded (its attachments go along)
};

const transport = () =>
  nodemailer.createTransport({
    host: mailboxHost,
    port: 465,
    secure: true,
    auth: { user: mailboxAddress, pass: env.PRINCIPAL_MAIL_PASS },
  });

// Sends from principal@ and keeps a copy in its Sent folder, so webmail shows it too.
export async function sendFromMailbox(email: OutgoingEmail) {
  const domain = mailboxAddress.split("@")[1] ?? "localhost";
  const headers: { inReplyTo?: string; references?: string[] } = {};
  const files = [...email.files];

  if (email.replyTo) {
    const { folder, uid } = email.replyTo;
    const original = await inFolder(folder, async (client) => (await readSource(client, uid)).mail);
    if (original.messageId) {
      headers.inReplyTo = original.messageId;
      const earlier = Array.isArray(original.references) ? original.references : original.references ? [original.references] : [];
      headers.references = [...earlier, original.messageId];
    }
  }
  if (email.forward) {
    const { folder, uid } = email.forward;
    const original = await inFolder(folder, async (client) => (await readSource(client, uid)).mail);
    for (const file of original.attachments) {
      if (file.related) continue;
      files.push({ filename: file.filename ?? "attachment", contentType: file.contentType, content: file.content });
    }
  }

  const raw = await new MailComposer({
    from: { name: env.PRINCIPAL_MAIL_NAME, address: mailboxAddress },
    to: email.to,
    cc: email.cc.length ? email.cc : undefined,
    subject: email.subject,
    text: email.text,
    messageId: `<${randomUUID()}@${domain}>`,
    date: new Date(),
    ...headers,
    attachments: files.map((file) => ({ filename: file.filename, contentType: file.contentType, content: file.content })),
  })
    .compile()
    .build();

  try {
    await transport().sendMail({ envelope: { from: mailboxAddress, to: [...email.to, ...email.cc] }, raw });
  } catch (error) {
    throw new ApiError(502, `The mail server did not accept the email: ${(error as Error).message}`);
  }

  // The email has gone; a failure from here on only means the Sent copy or the "answered" mark is missing.
  try {
    await withMailbox(async (client) => {
      const sent = await findFolder(client, "\\Sent", "Sent");
      await client.append(sent, raw, ["\\Seen"]);
      if (email.replyTo) {
        const lock = await client.getMailboxLock(email.replyTo.folder);
        try {
          await client.messageFlagsAdd(String(email.replyTo.uid), ["\\Answered"], { uid: true });
        } finally {
          lock.release();
        }
      }
    });
  } catch (error) {
    console.error("Sent, but could not save a copy in Sent:", (error as Error).message);
  }
}
