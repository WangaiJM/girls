import { Schema, model } from "mongoose";

// Every email the system sends. It is also the outbox: an email is saved as "queued"
// and the mail queue (services/mailQueue.ts) sends it, keeping under the hourly limit.
export const EMAIL_STATUSES = ["queued", "sending", "sent", "failed", "bounced", "logged"] as const;

const emailLogSchema = new Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    // What the email was for, e.g. "contact-office", "announcement", "fees"
    category: { type: String, required: true },
    // queued = waiting to be sent, sending = being sent right now,
    // sent = accepted by the mail server, failed = gave up (see error),
    // bounced = sent, but the receiving server reported it couldn't deliver it (see error),
    // logged = development mode: printed in the terminal, not sent
    status: { type: String, enum: EMAIL_STATUSES, required: true },
    error: { type: String },

    // The email itself, kept so it can be sent later, retried, or read by an admin.
    text: { type: String },
    html: { type: String },
    replyTo: { type: String },

    // 1 = an email to one person (receipt, absence, contact reply), 2 = part of a bulk mailing.
    // Single emails go first, so a big mailing doesn't hold up a receipt.
    priority: { type: Number, default: 1 },
    // Groups a mailing, e.g. the announcement's id, so its progress can be counted.
    batch: { type: String },

    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date },
    sentAt: { type: Date },
    // Our own Message-ID, so a bounce report can be matched back to this email.
    messageId: { type: String },
    bouncedAt: { type: Date },
  },
  { timestamps: true },
);

// The queue looks for due emails, and the hourly limit counts recent sends.
emailLogSchema.index({ status: 1, priority: 1, nextAttemptAt: 1 });
emailLogSchema.index({ sentAt: 1 });
emailLogSchema.index({ batch: 1 });
emailLogSchema.index({ messageId: 1 });

export const EmailLog = model("EmailLog", emailLogSchema);
