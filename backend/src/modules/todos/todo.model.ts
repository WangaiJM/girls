import { Schema, model } from "mongoose";

// One task on a user's personal to-do list. Private: only its owner sees it.
const todoSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
    dueDate: { type: String }, // "YYYY-MM-DD", optional
    done: { type: Boolean, default: false },
    doneAt: { type: Date },
  },
  { timestamps: true },
);

todoSchema.index({ user: 1, done: 1 });

export const Todo = model("Todo", todoSchema);
