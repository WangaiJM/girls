import { Schema, model } from "mongoose";
import { AUDIENCES } from "../announcements/announcement.model.js";
import { REPEATS } from "./repeat.js";

export const EVENT_CATEGORIES = ["term", "exam", "meeting", "sports", "holiday", "other"] as const;

// An event on the school calendar, e.g. "Term 1 opens", "Mid-term exams", "Parents' meeting".
// Dates are plain "YYYY-MM-DD" strings (Kenyan dates), like attendance, so there are no time zone surprises.
// The audience works like announcements: "public" also shows it on the website's Home page.
const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category: { type: String, enum: EVENT_CATEGORIES, default: "other" },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true }, // same as startDate for a one-day event
    startTime: { type: String }, // "14:00", optional (all day when empty)
    endTime: { type: String },
    location: { type: String, trim: true },
    audience: { type: [String], enum: AUDIENCES, required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Repeating events (see repeat.ts): startDate/endDate are the first date; the others are worked
    // out when asked for. repeatUntil = the last day a date may start (empty only for yearly = no end).
    repeat: { type: String, enum: REPEATS, default: "none" },
    repeatUntil: { type: String },
    skipDates: { type: [String], default: undefined }, // single dates taken out of the series
    // The last day the event (or any of its dates) reaches, for range queries. Older events
    // saved before repeats existed don't have it; their endDate is used instead.
    lastDate: { type: String },
  },
  { timestamps: true },
);

eventSchema.index({ startDate: 1, endDate: 1 });
eventSchema.index({ startDate: 1, lastDate: 1 });

export const SchoolEvent = model("SchoolEvent", eventSchema, "events");
