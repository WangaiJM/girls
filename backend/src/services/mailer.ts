// Sends email through the school's SMTP mailbox and records each attempt in the email log.
// With no SMTP_HOST set (development), emails are printed in the terminal instead of sent.
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { EmailLog } from "../modules/email/emailLog.model.js";

const smtpConfigured = env.SMTP_HOST !== "";

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === "true",
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null;

type Email = {
  to: string;
  subject: string;
  text: string;
  category: string;
  replyTo?: string;
};

// Returns true if the email was sent (or logged in development), false if it failed.
// Never throws, so a mail problem doesn't break the request that triggered it.
export async function sendEmail(email: Email): Promise<boolean> {
  if (!transporter) {
    console.log(
      `\n---- EMAIL (development mode, not sent) ----\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n-------------------------------------------\n`,
    );
    await EmailLog.create({ to: email.to, subject: email.subject, category: email.category, status: "logged" });
    return true;
  }

  try {
    await transporter.sendMail({
      from: env.MAIL_FROM,
      to: email.to,
      replyTo: email.replyTo,
      subject: email.subject,
      text: email.text,
    });
    await EmailLog.create({ to: email.to, subject: email.subject, category: email.category, status: "sent" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Email to ${email.to} failed: ${message}`);
    await EmailLog.create({
      to: email.to,
      subject: email.subject,
      category: email.category,
      status: "failed",
      error: message,
    });
    return false;
  }
}

// Text added to the end of every email.
export const emailFooter = `\n\n--\nPetal Girls School\nP.O. Box 659 - 20117 Naivasha\nTel: +254 768 455 739`;
