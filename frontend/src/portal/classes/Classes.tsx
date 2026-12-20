// Classes (grade + stream + year). Admins add, edit and delete them; staff can view the list.
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { SchoolClass } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { currentYear, grades } from "../students/studentOptions";

type Teacher = { id: string; name: string; position?: string };

type FormValues = { grade: string; stream: string; year: string; classTeacherId: string };

const emptyForm: FormValues = { grade: "10", stream: "", year: String(currentYear), classTeacherId: "" };

const Classes = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [yearFilter, setYearFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // The form is shown when adding (editingId "") or editing (editingId = class id).
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadClasses = async () => {
    try {
      const data = await api<{ classes: SchoolClass[] }>("/classes");
      setClasses(data.classes);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classes.");
    }
  };

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load classes."))
      .finally(() => setLoading(false));
  }, []);

  // Only admins pick class teachers.
  useEffect(() => {
    if (!isAdmin) return;
    api<{ teachers: Teacher[] }>("/classes/teachers")
      .then((data) => setTeachers(data.teachers))
      .catch(() => setTeachers([]));
  }, [isAdmin]);

  const years = [...new Set(classes.map((c) => c.year))];
  const shown = yearFilter ? classes.filter((c) => String(c.year) === yearFilter) : classes;

  const openNewForm = () => {
    setEditingId("");
    setValues(emptyForm);
    setFormOpen(true);
    setMessage("");
    setError("");
  };

  const openEditForm = (schoolClass: SchoolClass) => {
    setEditingId(schoolClass.id);
    setValues({
      grade: String(schoolClass.grade),
      stream: schoolClass.stream,
      year: String(schoolClass.year),
      classTeacherId: schoolClass.classTeacherId ?? "",
    });
    setFormOpen(true);
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { ...values, grade: Number(values.grade), year: Number(values.year) };
      if (editingId) {
        await api(`/classes/${editingId}`, { method: "PATCH", body });
        setMessage("Class saved.");
      } else {
        await api("/classes", { method: "POST", body });
        setMessage(`Grade ${values.grade} ${values.stream.trim()} added.`);
      }
      setFormOpen(false);
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the class.");
    } finally {
      setSaving(false);
    }
  };

  const deleteClass = async (schoolClass: SchoolClass) => {
    if (!window.confirm(`Delete ${schoolClass.name} (${schoolClass.year})?`)) return;
    setMessage("");
    setError("");
    try {
      await api(`/classes/${schoolClass.id}`, { method: "DELETE" });
      setMessage("Class deleted.");
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the class.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Classes</h2>
        {isAdmin && !formOpen && (
          <button type="button" className="portal-button" onClick={openNewForm}>
            Add class
          </button>
        )}
      </div>
      <p className="portal-muted">
        A class is one stream of a grade for one school year, e.g. Grade 10 Rose for {currentYear}.
      </p>

      {formOpen && (
        <form className="portal-card portal-form portal-form--grid" onSubmit={handleSubmit}>
          <h3>{editingId ? "Edit class" : "New class"}</h3>
          <label className="portal-field">
            Grade
            <select value={values.grade} onChange={(e) => setValues({ ...values, grade: e.target.value })}>
              {grades.map((g) => (
                <option key={g} value={g}>Grade {g}</option>
              ))}
            </select>
          </label>
          <label className="portal-field">
            Stream name
            <input
              value={values.stream}
              onChange={(e) => setValues({ ...values, stream: e.target.value })}
              placeholder="e.g. Rose, East, A"
              required
            />
          </label>
          <label className="portal-field">
            School year
            <input
              type="number"
              value={values.year}
              onChange={(e) => setValues({ ...values, year: e.target.value })}
              required
            />
          </label>
          <label className="portal-field">
            Class teacher (optional)
            <select
              value={values.classTeacherId}
              onChange={(e) => setValues({ ...values, classTeacherId: e.target.value })}
            >
              <option value="">None yet</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.position ? ` · ${t.position}` : ""}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="portal-error portal-form__note" role="alert">{error}</p>}
          <div className="portal-form__actions">
            <button className="portal-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : editingId ? "Save changes" : "Add class"}
            </button>
            <button className="portal-button portal-button--light" type="button" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {years.length > 1 && (
        <div className="portal-toolbar">
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} aria-label="Filter by year">
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      )}

      {!formOpen && error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading classes…</p>
      ) : shown.length === 0 ? (
        <p className="portal-muted">No classes yet.{isAdmin && " Add one to start placing students in streams."}</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Year</th>
                <th>Class teacher</th>
                <th>Students</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id} className={editingId === c.id && formOpen ? "is-selected" : undefined}>
                  <td>{c.name}</td>
                  <td>{c.year}</td>
                  <td>{c.classTeacherName ?? <span className="portal-muted">Not set</span>}</td>
                  <td>
                    <Link to={`/portal/students?classId=${c.id}`}>{c.studentCount}</Link>
                  </td>
                  {isAdmin && (
                    <td className="portal-table__actions">
                      <button type="button" onClick={() => openEditForm(c)}>Edit</button>
                      <button type="button" className="danger" onClick={() => deleteClass(c)}>Delete</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Classes;
