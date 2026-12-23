// Delivery check: reads the sending (noreply) mailbox for bounce reports, the automatic
// "could not deliver your message" emails that mail servers send back.
//
// Every 15 minutes it looks at new messages in the inbox. For each bounce report it marks the
// email in the email log as "bounced" and flags the user whose address it was, so an admin can
// fix the address. Reports it recognises are moved to a "Processed" folder; anything else is
// left in the inbox, starred, for a person to read.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "../config/env.js";
import { EmailLog } from "../modules/email/emailLog.model.js";
import { User } from "../modules/users/user.model.js";

const CHECK_EVERY = 15 * 60 * 1000;
// At most this many messages per check, so a full mailbox can't keep the server busy.
const MAX_PER_CHECK = 50;

export type BounceReport =
  // The email could not be delivered: these log ids / addresses, for this reason.
  | { kind: "failed"; logIds: string[]; recipients: string[]; reason: string }
  // Only a "still trying" warning: nothing to mark yet.
  | { kind: "delayed" }
  // Not a bounce report at all.
  | { kind: "other" };

const looksLikeBounceSender = /mailer-daemon|postmaster|mail delivery (subsystem|system)/i;
const looksLikeBounceSubject =
  /undeliver|delivery status notification|delivery (failure|has failed|failed)|mail delivery failed|returned mail|failure notice|could not be delivered|not delivered/i;
const looksLikeDelaySubject = /delay|still undelivered|warning:/i;

// Puts a mail server's answer on one line. Servers repeat the code on every line of a long
// answer ("550-5.1.1 The email ... 550-5.1.1 double-checking ..."), so only the first is kept.
function cleanReason(text: string) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  const code = /^[45]\d\d[- ]\d\.\d{1,3}\.\d{1,3}/.exec(oneLine)?.[0] ?? "";
  const rest = oneLine.slice(code.length).replace(/ [45]\d\d[- ]\d\.\d{1,3}\.\d{1,3}\b/g, "");
  return (code.replace("-", " ") + rest).replace(/\s+/g, " ").trim();
}

// Reads one raw email and says whether it is a bounce report, and if so for what.
// Works with standard reports (multipart/report, with "Action: failed" lines) and with
// older plain-text bounces such as Exim's, which cPanel servers use.
export async function readBounceReport(raw: Buffer | string): Promise<BounceReport> {
  const mail = await simpleParser(raw);
  const subject = mail.subject ?? "";
  const from = mail.from?.text ?? "";
  // A standard bounce is "Content-Type: multipart/report; report-type=delivery-status".
  const contentType = mail.headers.get("content-type") as { value?: string; params?: Record<string, string> } | undefined;
  const isReport = contentType?.value === "multipart/report" && contentType.params?.["report-type"] === "delivery-status";

  if (!isReport && !looksLikeBounceSender.test(from) && !looksLikeBounceSubject.test(subject)) return { kind: "other" };

  // Everything readable in the report: the raw source, its text, and any attached parts
  // (the delivery-status part and the copy of our original email).
  const allText = [
    typeof raw === "string" ? raw : raw.toString("utf8"),
    mail.text ?? "",
    ...mail.attachments.map((part) => part.content.toString("utf8")),
  ].join("\n");

  const failed = /^Action:\s*failed/im.test(allText);
  const delayed = /^Action:\s*delayed/im.test(allText);
  if (!failed && (delayed || looksLikeDelaySubject.test(subject))) return { kind: "delayed" };

  // Our Message-IDs look like <email-<log id>@domain>, so the report tells us which email it was.
  const logIds = [...new Set([...allText.matchAll(/<email-([0-9a-f]{24})@/gi)].map((m) => m[1].toLowerCase()))];

  const recipients = new Set<string>();
  // Standard report: "Final-Recipient: rfc822; jane@example.com"
  for (const m of allText.matchAll(/^Final-Recipient:\s*rfc822;\s*<?([^\s<>]+@[^\s<>]+)>?/gim)) recipients.add(m[1].toLowerCase());
  // Exim adds this header to its bounces.
  const failedHeader = mail.headers.get("x-failed-recipients");
  if (typeof failedHeader === "string") {
    for (const address of failedHeader.split(",")) if (address.includes("@")) recipients.add(address.trim().toLowerCase());
  }

  // "(.+ followed by indented lines)": long answers are folded over several lines.
  const found =
    /^Diagnostic-Code:\s*(?:smtp;\s*)?(.+(?:\r?\n[ \t]+.+)*)/im.exec(allText)?.[1] ??
    /said:\s*(.+(?:\r?\n[ \t]+.+)*)/im.exec(allText)?.[1] ??
    /^\s*(5\d\d[ -].+)$/m.exec(allText)?.[1];
  const reason = found ? cleanReason(found) : "The receiving mail server reported that the email could not be delivered.";

  if (logIds.length === 0 && recipients.size === 0) return { kind: "other" };
  return { kind: "failed", logIds, recipients: [...recipients], reason: reason.trim().slice(0, 300) };
}

// Marks the bounced emails and flags the users. Returns false if nothing in our records matched.
export async function recordBounce(report: { logIds: string[]; recipients: string[]; reason: string }) {
  const now = new Date();
  const addresses = new Set(report.recipients);
  let matched = false;

  for (const id of report.logIds) {
    const email = await EmailLog.findOneAndUpdate(
      { _id: id, status: { $in: ["sent", "bounced"] } },
      { status: "bounced", bouncedAt: now, error: report.reason },
    ).catch(() => null);
    if (email) {
      matched = true;
      addresses.add(email.to.toLowerCase());
    }
  }

  // No Message-ID quoted in the report: mark the latest email sent to that address in the last week.
  if (report.logIds.length === 0) {
    for (const address of report.recipients) {
      const email = await EmailLog.findOneAndUpdate(
        { to: address, status: "sent", sentAt: { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
        { status: "bounced", bouncedAt: now, error: report.reason },
        { sort: { sentAt: -1 } },
      );
      if (email) matched = true;
    }
  }

  for (const address of addresses) {
    const result = await User.updateMany({ email: address }, { emailBouncedAt: now, emailBounceReason: report.reason });
    if (result.matchedCount > 0) matched = true;
  }
  return matched;
}

// What the Email Log page shows about the bounce check.
export const bounceCheckStatus: { enabled: boolean; lastRunAt?: Date; lastError?: string; lastFound?: number } = {
  enabled: env.IMAP_HOST !== "",
};

async function processedFolder(client: ImapFlow) {
  const folders = await client.list();
  const existing = folders.find((folder) => folder.name === "Processed");
  if (existing) return existing.path;
  const created = await client.mailboxCreate("Processed");
  return created.path;
}

let busy = false;

export async function checkForBounces() {
  if (!bounceCheckStatus.enabled || busy) return;
  busy = true;
  let found = 0;
  const client = new ImapFlow({
    host: env.IMAP_HOST,
    port: env.IMAP_PORT,
    secure: env.IMAP_PORT === 993,
    auth: { user: env.IMAP_USER || env.SMTP_USER, pass: env.IMAP_PASS || env.SMTP_PASS },
    logger: false,
  });
  // Without this, a dropped connection would crash the server.
  client.on("error", (error: Error) => console.error("Bounce check connection error:", error.message));

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const folder = await processedFolder(client).catch(() => null);
      // New messages not yet starred (starred = already looked at and left for a person).
      const uids = (await client.search({ seen: false, flagged: false }, { uid: true })) || [];

      for (const uid of uids.slice(0, MAX_PER_CHECK)) {
        const message = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!message || !message.source) continue;
        const report = await readBounceReport(message.source);

        const handled =
          report.kind === "delayed" || (report.kind === "failed" && (await recordBounce(report)));
        if (report.kind === "failed" && handled) found += 1;

        if (handled) {
          if (folder) await client.messageMove(String(uid), folder, { uid: true });
          else await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
        } else {
          // Not something we understand: star it and leave it for a person to read.
          await client.messageFlagsAdd(String(uid), ["\\Flagged"], { uid: true });
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
    bounceCheckStatus.lastError = undefined;
    bounceCheckStatus.lastFound = found;
    if (found > 0) console.log(`Bounce check: ${found} bounced email(s) recorded.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    bounceCheckStatus.lastError = message;
    console.error(`Bounce check failed: ${message}`);
    client.close();
  } finally {
    bounceCheckStatus.lastRunAt = new Date();
    busy = false;
  }
}

// Started once the database is connected. The first check waits a minute after start-up.
export function startBounceCheck() {
  if (!bounceCheckStatus.enabled) return;
  setTimeout(() => {
    void checkForBounces();
    setInterval(checkForBounces, CHECK_EVERY);
  }, 60 * 1000);
}
