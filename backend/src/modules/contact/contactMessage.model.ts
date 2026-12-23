import { Schema, model } from "mongoose";

// A message sent through the website's Contact page.
const contactMessageSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    isRead: { type: Boolean, default: false },
    // When it was answered from Principal's Email (Website Messages → Reply from principal@).
    repliedAt: { type: Date },
    // The hidden spam-trap field was filled in. Usually a spam bot, but browser
    // autofill can do it too, so the message is kept (not emailed) for an admin to check.
    isSpam: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const ContactMessage = model("ContactMessage", contactMessageSchema);
