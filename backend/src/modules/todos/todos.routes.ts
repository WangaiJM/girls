// Personal to-do list. Every logged-in user has one, and sees only their own tasks.
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import type { UserDoc } from "../users/user.model.js";
import { Todo } from "./todo.model.js";

const router = Router();
router.use(requireAuth);

const todoSchema = z.object({
  title: z.string().trim().min(1, "Enter the task").max(200),
  notes: z.string().trim().max(2000).optional(),
  dueDate: z.iso.date("Enter a valid due date").optional().or(z.literal("")), // "" means no due date
});

// Editing can change any field, or just tick the task done.
const updateSchema = todoSchema.partial().extend({ done: z.boolean().optional() });

type TodoRecord = {
  _id: unknown;
  title: string;
  notes?: string | null;
  dueDate?: string | null;
  done: boolean;
  doneAt?: Date | null;
  createdAt: Date;
};

function todoView(t: TodoRecord) {
  return {
    id: String(t._id),
    title: t.title,
    notes: t.notes || undefined,
    dueDate: t.dueDate || undefined,
    done: t.done,
    doneAt: t.doneAt ?? undefined,
    createdAt: t.createdAt,
  };
}

async function findOwnTodo(user: UserDoc, id: unknown) {
  const filter: Record<string, unknown> = { _id: id, user: user._id };
  const todo = await Todo.findOne(filter).catch(() => null);
  if (!todo) throw new ApiError(404, "Task not found.");
  return todo;
}

// GET /api/todos — open tasks (those with a due date first, soonest first), then the latest 50 done.
router.get("/", async (req, res) => {
  const open = (await Todo.find({ user: req.user!._id, done: false }).sort({ createdAt: 1 }).lean()) as unknown as TodoRecord[];
  // Sorted here so tasks without a due date go last.
  open.sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const done = (await Todo.find({ user: req.user!._id, done: true }).sort({ doneAt: -1 }).limit(50).lean()) as unknown as TodoRecord[];
  res.json({ open: open.map(todoView), done: done.map(todoView) });
});

router.post("/", async (req, res) => {
  const data = todoSchema.parse(req.body);
  const todo = await Todo.create({
    user: req.user!._id,
    title: data.title,
    notes: data.notes || undefined,
    dueDate: data.dueDate || undefined,
  });
  res.status(201).json({ todo: todoView(todo.toObject() as unknown as TodoRecord) });
});

router.patch("/:id", async (req, res) => {
  const data = updateSchema.parse(req.body);
  const todo = await findOwnTodo(req.user!, req.params.id);
  if (data.title !== undefined) todo.title = data.title;
  if (data.notes !== undefined) todo.set("notes", data.notes || undefined);
  if (data.dueDate !== undefined) todo.set("dueDate", data.dueDate || undefined);
  if (data.done !== undefined && data.done !== todo.done) {
    todo.done = data.done;
    todo.set("doneAt", data.done ? new Date() : undefined);
  }
  await todo.save();
  res.json({ todo: todoView(todo.toObject() as unknown as TodoRecord) });
});

// DELETE /api/todos/done — clear every finished task.
router.delete("/done", async (req, res) => {
  const { deletedCount } = await Todo.deleteMany({ user: req.user!._id, done: true });
  res.json({ message: `Cleared ${deletedCount} finished task${deletedCount === 1 ? "" : "s"}.` });
});

router.delete("/:id", async (req, res) => {
  const todo = await findOwnTodo(req.user!, req.params.id);
  await todo.deleteOne();
  res.json({ message: "Task deleted." });
});

export default router;
