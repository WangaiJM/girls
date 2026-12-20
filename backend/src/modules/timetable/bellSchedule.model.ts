import { Schema, model, type Types } from "mongoose";

// The school day's periods: lessons and breaks, in order. There is only ever one schedule
// document; admins edit it on the Bell Times page. Timetable lessons point at a period's _id,
// so editing a period's times keeps the lessons in it.
const bellScheduleSchema = new Schema(
  {
    periods: [
      {
        name: { type: String, required: true, trim: true }, // e.g. "Lesson 1", "Tea break"
        start: { type: String, required: true }, // "08:00" (24-hour)
        end: { type: String, required: true },
        isBreak: { type: Boolean, default: false }, // breaks have no lessons
      },
    ],
  },
  { timestamps: true },
);

export const BellSchedule = model("BellSchedule", bellScheduleSchema);

export type Period = { _id: Types.ObjectId; name: string; start: string; end: string; isBreak: boolean };

// Used until the school's own bell times are entered: 8 lessons of 40 minutes, 8:00 to 4:00.
export const DEFAULT_PERIODS = [
  { name: "Lesson 1", start: "08:00", end: "08:40", isBreak: false },
  { name: "Lesson 2", start: "08:40", end: "09:20", isBreak: false },
  { name: "Short break", start: "09:20", end: "09:30", isBreak: true },
  { name: "Lesson 3", start: "09:30", end: "10:10", isBreak: false },
  { name: "Lesson 4", start: "10:10", end: "10:50", isBreak: false },
  { name: "Tea break", start: "10:50", end: "11:20", isBreak: true },
  { name: "Lesson 5", start: "11:20", end: "12:00", isBreak: false },
  { name: "Lesson 6", start: "12:00", end: "12:40", isBreak: false },
  { name: "Lunch", start: "12:40", end: "14:00", isBreak: true },
  { name: "Lesson 7", start: "14:00", end: "14:40", isBreak: false },
  { name: "Lesson 8", start: "14:40", end: "15:20", isBreak: false },
  { name: "Games and clubs", start: "15:20", end: "16:00", isBreak: true },
];

// The school's periods in time order. Saves the default first time, so every period has a fixed id.
export async function getPeriods(): Promise<Period[]> {
  let schedule = await BellSchedule.findOne();
  if (!schedule) schedule = await BellSchedule.create({ periods: DEFAULT_PERIODS });
  const periods = schedule.periods.map((p) => ({
    _id: p._id,
    name: p.name,
    start: p.start,
    end: p.end,
    isBreak: Boolean(p.isBreak),
  }));
  return periods.sort((a, b) => a.start.localeCompare(b.start));
}
