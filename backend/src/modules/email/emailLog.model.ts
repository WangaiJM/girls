import { Schema, model } from "mongoose";

// One record for every email the system tries to send.
const emailLogSchema = new Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    // What the email was for, e.g. "contact-office", "contact-autoreply", "announcement"
    category: { type: String, required: true },
    // sent = delivered to the mail server, logged = development mode (not sent), failed = error
    status: { type: String, enum: ["sent", "logged", "failed"], required: true },
    error: { type: String },
  },
  { timestamps: true },
);

export const EmailLog = model("EmailLog", emailLogSchema);
