// Sends the queued emails in the email log through the school's SMTP mailbox.
//
// Shared hosting limits how many emails a mailbox may send per hour (MAIL_MAX_PER_HOUR), so emails
// wait in the log as "queued" and go out in order: single emails (receipts, absences) before bulk
// mailings, oldest first. The count of emails sent in the last hour is read from the log, so a
// restart doesn't reset it. A temporary problem is retried later; a permanent one fails at once.
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { EmailLog } from "../modules/email/emailLog.model.js";
import { emailLogo, LOGO_CID } from "./emailTemplate.js";

export const smtpConfigured = env.SMTP_HOST !== "";

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === "true",
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      // Keep one connection open for a run of emails instead of logging in for each one.
      pool: true,
      maxConnections: 1,
    })
  : null;

const HOUR = 60 * 60 * 1000;
const CHECK_EVERY = 30 * 1000;
// Minutes to wait before trying again after the 1st, 2nd and 3rd failed try. After that it fails.
const RETRY_AFTER_MINUTES = [5, 30, 120];

export const defaultReplyTo = () => env.MAIL_REPLY_TO || env.SCHOOL_OFFICE_EMAIL;

// Our own Message-ID, e.g. <email-6650c1…@petalgirlsschool.ac.ke>. A bounce report quotes it,
// which tells the bounce check exactly which email bounced.
const mailDomain = /@([^>\s]+)/.exec(env.MAIL_FROM)?.[1] ?? "localhost";
export const messageIdFor = (logId: string) => `<email-${logId}@${mailDomain}>`;

type QueuedEmail = {
  _id: unknown;
  to: string;
  subject: string;
  text?: string | null;
  html?: string | null;
  replyTo?: string | null;
  attempts: number;
};

type SmtpError = { message?: string; code?: string; responseCode?: number };

// Permanent: the receiving server refused this address or message (5xx), so trying again won't help.
// A login failure is also a 5xx, but that's our settings, so it is retried once they're fixed.
function isPermanent(err: SmtpError) {
  if (err.code === "EAUTH") return false;
  return (err.responseCode ?? 0) >= 500 || (err.code === "EENVELOPE" && !err.responseCode);
}

// Problems with our side (can't connect, can't log in) affect every email, so stop for this round.
function isServerProblem(err: SmtpError) {
  return err.code === "EAUTH" || !err.responseCode;
}

async function transmit(email: QueuedEmail) {
  // The crest the HTML points at (cid:…), attached as an inline picture.
  const logo = emailLogo();
  const attachments =
    logo && email.html?.includes(`cid:${LOGO_CID}`)
      ? [{ filename: "logo.png", content: logo, contentType: "image/png", cid: LOGO_CID }]
      : undefined;
  await transporter!.sendMail({
    attachments,
    from: env.MAIL_FROM,
    to: email.to,
    replyTo: email.replyTo ?? defaultReplyTo(),
    subject: email.subject,
    text: email.text ?? "",
    html: email.html ?? undefined,
    messageId: messageIdFor(String(email._id)),
    // Tells mail programs this is an automatic email, so out-of-office replies aren't sent back.
    headers: { "Auto-Submitted": "auto-generated" },
  });
}

// Sends one email that the queue has claimed. Returns "stop" if the mail server itself has a problem.
async function deliver(email: QueuedEmail): Promise<"done" | "stop"> {
  try {
    await transmit(email);
    await EmailLog.updateOne(
      { _id: email._id },
      { $set: { status: "sent", sentAt: new Date(), messageId: messageIdFor(String(email._id)) }, $unset: { error: 1, nextAttemptAt: 1 } },
    );
    return "done";
  } catch (error) {
    const err = error as SmtpError;
    const message = err.message ?? String(error);
    const retryIn = RETRY_AFTER_MINUTES[email.attempts - 1];

    if (!isPermanent(err) && retryIn !== undefined) {
      await EmailLog.updateOne(
        { _id: email._id },
        {
          status: "queued",
          nextAttemptAt: new Date(Date.now() + retryIn * 60 * 1000),
          error: `Try ${email.attempts} failed, trying again in ${retryIn} minutes: ${message}`,
        },
      );
    } else {
      await EmailLog.updateOne({ _id: email._id }, { status: "failed", error: message, $unset: { nextAttemptAt: 1 } });
    }
    console.error(`Email to ${email.to} failed (try ${email.attempts}): ${message}`);
    return isServerProblem(err) ? "stop" : "done";
  }
}

export const sentInLastHour = () => EmailLog.countDocuments({ sentAt: { $gte: new Date(Date.now() - HOUR) } });

let busy = false;
let runAgain = false;

// Sends due emails until the queue is empty or the hourly limit is reached.
async function processQueue() {
  if (!transporter) return;
  if (busy) {
    // Something was queued while we were sending: look again when this round ends.
    runAgain = true;
    return;
  }
  busy = true;
  try {
    do {
      runAgain = false;
      while ((await sentInLastHour()) < env.MAIL_MAX_PER_HOUR) {
        // Claim one email, so it is never sent twice.
        const email = await EmailLog.findOneAndUpdate(
          { status: "queued", nextAttemptAt: { $lte: new Date() } },
          { $set: { status: "sending" }, $inc: { attempts: 1 } },
          { sort: { priority: 1, createdAt: 1 }, returnDocument: "after" },
        );
        if (!email) break;
        if ((await deliver(email as unknown as QueuedEmail)) === "stop") break;
      }
    } while (runAgain);
  } catch (error) {
    console.error("Mail queue error:", error);
  } finally {
    busy = false;
  }
}

// Called after an email is queued, so a single email goes out straight away.
export function kickQueue() {
  void processQueue();
}

// Started once the database is connected.
export async function startMailQueue() {
  if (!transporter) {
    console.log("Email: SMTP_HOST is empty, so emails are printed here instead of sent.");
    return;
  }
  // An email left "sending" means the server stopped mid-send. Send it again: in the rare case the
  // mail server had already accepted it, the person gets it twice, which is better than never.
  await EmailLog.updateMany({ status: "sending" }, { status: "queued", nextAttemptAt: new Date() });

  transporter.verify().then(
    () => console.log(`Email: connected to ${env.SMTP_HOST}, up to ${env.MAIL_MAX_PER_HOUR} emails an hour.`),
    (error: SmtpError) => console.error(`Email: can't connect to ${env.SMTP_HOST}: ${error.message}`),
  );
  setInterval(processQueue, CHECK_EVERY);
  void processQueue();
}

// Sends one email at once, outside the queue, and reports the mail server's answer.
// Used by the admin's "Send test email" button.
export async function sendStraightAway(email: QueuedEmail): Promise<{ ok: boolean; error?: string }> {
  try {
    await transmit(email);
    await EmailLog.updateOne({ _id: email._id }, { status: "sent", sentAt: new Date(), messageId: messageIdFor(String(email._id)) });
    return { ok: true };
  } catch (error) {
    const message = (error as SmtpError).message ?? String(error);
    await EmailLog.updateOne({ _id: email._id }, { status: "failed", error: message });
    return { ok: false, error: message };
  }
}
