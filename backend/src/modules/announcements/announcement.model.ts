import { Schema, model } from "mongoose";

// Who can see an announcement. "public" means it also shows on the website's Home page.
export const AUDIENCES = ["public", "staff", "student", "parent"] as const;
export type Audience = (typeof AUDIENCES)[number];

const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    // Simple formatting marks (**bold**, *italic*, ## heading, - lists, [text](link)); never HTML.
    body: { type: String, required: true, trim: true },
    // Pictures and PDFs (the files themselves are AnnouncementFile documents)
    attachments: [
      {
        _id: false,
        file: { type: Schema.Types.ObjectId, ref: "AnnouncementFile", required: true },
        name: { type: String, required: true },
        mimeType: { type: String, required: true },
        size: { type: Number, required: true },
      },
    ],
    audience: { type: [String], enum: AUDIENCES, required: true },
    pinned: { type: Boolean, default: false }, // pinned ones are listed first
    publishAt: { type: Date, default: () => new Date() }, // hidden until this date
    expiresAt: { type: Date }, // hidden after this date (optional)
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // How many people were emailed about it, and when
    emailedCount: { type: Number, default: 0 },
    emailedAt: { type: Date },
  },
  { timestamps: true },
);

export const Announcement = model("Announcement", announcementSchema);

// Database filter for announcements that are visible right now.
export function liveFilter() {
  const now = new Date();
  return {
    publishAt: { $lte: now },
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
  };
}
