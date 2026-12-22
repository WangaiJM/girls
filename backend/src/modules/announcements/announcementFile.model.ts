import { Schema, model } from "mongoose";

// A picture or PDF attached to an announcement. Kept apart from the website's media library
// because these are not public: only people who can see the announcement may open them.
// A file is uploaded first (announcement still empty) and joined to its announcement on save;
// files never joined (the form was abandoned) are deleted after a day.
export const MAX_ATTACHMENTS = 5;

const announcementFileSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: "Announcement", index: true },
    name: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const AnnouncementFile = model("AnnouncementFile", announcementFileSchema);
