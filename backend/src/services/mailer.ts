// sendEmail() puts an email in the queue (the email log); services/mailQueue.ts sends it.
// With no SMTP_HOST set (development), emails are printed in the terminal instead of sent.
import { EmailLog } from "../modules/email/emailLog.model.js";
import { buildEmail, type EmailContent } from "./emailTemplate.js";
import { kickQueue, sendStraightAway, smtpConfigured } from "./mailQueue.js";

export type { EmailContent, EmailDetails } from "./emailTemplate.js";

type Email = {
  to: string;
  subject: string;
  category: string;
  content: EmailContent;
  replyTo?: string;
  // Part of a mailing to many people: sent after single emails such as receipts.
  bulk?: boolean;
  // Groups a mailing so its progress can be counted, e.g. the announcement's id.
  batch?: string;
};

function newLogEntry(email: Email) {
  const { text, html } = buildEmail(email.content);
  return {
    to: email.to,
    subject: email.subject,
    category: email.category,
    text,
    html,
    replyTo: email.replyTo,
    priority: email.bulk ? 2 : 1,
    batch: email.batch,
  };
}

function printEmail(to: string, subject: string, text: string) {
  console.log(
    `\n---- EMAIL (development mode, not sent) ----\nTo: ${to}\nSubject: ${subject}\n\n${text}\n-------------------------------------------\n`,
  );
}

// Returns true once the email is queued (or printed in development), false if it couldn't be saved.
// Never throws, so a mail problem doesn't break the request that triggered it.
export async function sendEmail(email: Email): Promise<boolean> {
  try {
    const entry = newLogEntry(email);
    if (!smtpConfigured) {
      printEmail(entry.to, entry.subject, entry.text);
      await EmailLog.create({ ...entry, status: "logged" });
      return true;
    }
    await EmailLog.create({ ...entry, status: "queued", nextAttemptAt: new Date() });
    kickQueue();
    return true;
  } catch (error) {
    console.error(`Could not queue the email to ${email.to}:`, error);
    return false;
  }
}

// Sends a test email straight away (not through the queue) and returns the mail server's answer,
// so an admin can check the mailbox settings.
export async function sendTestEmail(to: string): Promise<{ ok: boolean; mode: "sent" | "logged"; error?: string }> {
  const entry = newLogEntry({
    to,
    subject: "Test email from the school portal",
    category: "test",
    content: {
      greeting: "Hello,",
      paragraphs: [
        "This is a test email from the Petal Girls Senior School portal. If you can read it, the school's email settings work.",
        "You don't need to reply.",
      ],
      button: { label: "Open the portal", path: "/portal" },
    },
  });

  if (!smtpConfigured) {
    printEmail(entry.to, entry.subject, entry.text);
    await EmailLog.create({ ...entry, status: "logged" });
    return { ok: true, mode: "logged" };
  }
  const log = await EmailLog.create({ ...entry, status: "sending", attempts: 1 });
  const result = await sendStraightAway(log.toObject());
  return { ...result, mode: "sent" };
}
