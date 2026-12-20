// Personal to-do list. Private to each user: add a task, tick it when done.
// Overdue and due-today tasks are highlighted.
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Todo } from "../../api/types";
import { formatDay, todayKey } from "../calendar/calendarOptions";

type TodoLists = { open: Todo[]; done: Todo[] };

const emptyForm = { title: "", dueDate: "", notes: "" };

const Todos = () => {
  const [lists, setLists] = useState<TodoLists>({ open: [], done: [] });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(""); // the task being edited in the form, if any
  const [showDone, setShowDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<TodoLists>("/todos")
      .then(setLists)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your tasks."))
      .finally(() => setLoading(false));
  }, []);

  const reload = async () => setLists(await api<TodoLists>("/todos"));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (editingId) {
        await api(`/todos/${editingId}`, { method: "PATCH", body: form });
      } else {
        await api("/todos", { method: "POST", body: form });
      }
      setForm(emptyForm);
      setEditingId("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the task.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (todo: Todo) => {
    setEditingId(todo.id);
    setForm({ title: todo.title, dueDate: todo.dueDate ?? "", notes: todo.notes ?? "" });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingId("");
    setForm(emptyForm);
  };

  const setDone = async (todo: Todo, done: boolean) => {
    setError("");
    try {
      await api(`/todos/${todo.id}`, { method: "PATCH", body: { done } });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the task.");
    }
  };

  const deleteTodo = async (todo: Todo) => {
    if (!window.confirm(`Delete "${todo.title}"?`)) return;
    setError("");
    try {
      await api(`/todos/${todo.id}`, { method: "DELETE" });
      if (editingId === todo.id) cancelEdit();
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the task.");
    }
  };

  const clearDone = async () => {
    if (!window.confirm("Delete every finished task?")) return;
    try {
      const res = await api<{ message: string }>("/todos/done", { method: "DELETE" });
      setMessage(res.message);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear finished tasks.");
    }
  };

  const today = todayKey();
  const dueLabel = (todo: Todo) => {
    if (!todo.dueDate) return null;
    if (todo.dueDate < today) return <span className="portal-status portal-status--failed">Overdue · {formatDay(todo.dueDate)}</span>;
    if (todo.dueDate === today) return <span className="portal-status portal-status--scheduled">Due today</span>;
    return <span className="portal-muted">Due {formatDay(todo.dueDate)}</span>;
  };

  return (
    <div>
      <h2>My To-Do List</h2>
      <p className="portal-muted">Your own tasks. No one else can see them.</p>

      <form className="portal-card portal-form todo-form" onSubmit={handleSubmit}>
        <label className="portal-field">
          {editingId ? "Edit task" : "New task"}
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={200}
            placeholder="e.g. Mark Grade 10 CAT papers"
            required
          />
        </label>
        <label className="portal-field">
          Due (optional)
          <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
        </label>
        <label className="portal-field todo-form__notes">
          Notes (optional)
          <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} />
        </label>
        <div className="portal-form__actions">
          <button className="portal-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : editingId ? "Save task" : "Add task"}
          </button>
          {editingId && (
            <button className="portal-button portal-button--light" type="button" onClick={cancelEdit}>Cancel</button>
          )}
        </div>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : lists.open.length === 0 ? (
        <p className="portal-muted">Nothing to do. Add a task above.</p>
      ) : (
        <ul className="todo-list">
          {lists.open.map((todo) => (
            <li key={todo.id} className={editingId === todo.id ? "is-selected" : undefined}>
              <input type="checkbox" checked={false} onChange={() => setDone(todo, true)} aria-label={`Mark "${todo.title}" done`} />
              <div className="todo-list__text">
                <strong>{todo.title}</strong> {dueLabel(todo)}
                {todo.notes && <p className="portal-muted">{todo.notes}</p>}
              </div>
              <div className="portal-table__actions">
                <button type="button" onClick={() => startEdit(todo)}>Edit</button>
                <button type="button" className="danger" onClick={() => deleteTodo(todo)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {lists.done.length > 0 && (
        <section>
          <div className="portal-heading portal-heading--section">
            <button type="button" className="link-button" onClick={() => setShowDone(!showDone)}>
              {showDone ? "Hide" : "Show"} finished tasks ({lists.done.length})
            </button>
            {showDone && (
              <button type="button" className="link-button" onClick={clearDone}>Clear finished tasks</button>
            )}
          </div>
          {showDone && (
            <ul className="todo-list todo-list--done">
              {lists.done.map((todo) => (
                <li key={todo.id}>
                  <input type="checkbox" checked onChange={() => setDone(todo, false)} aria-label={`Mark "${todo.title}" not done`} />
                  <div className="todo-list__text">
                    <s>{todo.title}</s>
                  </div>
                  <div className="portal-table__actions">
                    <button type="button" className="danger" onClick={() => deleteTodo(todo)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};

export default Todos;
