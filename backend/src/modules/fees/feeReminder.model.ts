import { Schema, model } from "mongoose";

// One sending of fee reminders (Fee Balances → Send reminders). Its id is the emails' `batch`, so
// the Email Log shows it as one mailing. The latest one decides when reminders can be sent again
// (once a week, so parents aren't emailed about the same balance over and over).
const feeReminderSchema = new Schema(
  {
    minBalance: { type: Number, required: true }, // students owing at least this much
    students: { type: Number, default: 0 },
    emails: { type: Number, default: 0 },
    sentBy: { type: Schema.Types.ObjectId, ref: "User" },
    sentByName: { type: String },
  },
  { timestamps: true },
);

export const FeeReminder = model("FeeReminder", feeReminderSchema);
