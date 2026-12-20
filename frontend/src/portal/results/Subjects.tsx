// The school's subject list. Admins add, rename and delete subjects; staff can view.
// Core subjects are taken by every student; electives are ticked on each student's record.
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Subject } from "../../api/types";
import { useAuth } from "../../auth/authContext";

const emptyForm = { name: "", code: "", isCore: false };

const Subjects = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [values, setValues] = useState(emptyForm);

  const loadSubjects = async () => {
    const data = await api<{ subjects: Subject[] }>("/subjects");
    setSubjects(data.subjects);
  };

  useEffect(() => {
    api<{ subjects: Subject[] }>("/subjects")
      .then((data) => setSubjects(data.subjects))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load subjects."))
      .finally(() => setLoading(false));
  }, []);

  const openForm = (subject?: Subject) => {
    setEditingId(subject?.id ?? "");
    setValues(subject ? { name: subject.name, code: subject.code ?? "", isCore: subject.isCore } : emptyForm);
    setFormOpen(true);
    setError("");
    setMessage("");
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      if (editingId) await api(`/subjects/${editingId}`, { method: "PATCH", body: values });
      else await api("/subjects", { method: "POST", body: values });
      setMessage(editingId ? "Subject saved." : `${values.name.trim()} added.`);
      setFormOpen(false);
      await loadSubjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the subject.");
    }
  };

  const deleteSubject = async (subject: Subject) => {
    if (!window.confirm(`Delete ${subject.name}? It will also be removed from students' subject lists.`)) return;
    setError("");
    setMessage("");
    try {
      await api(`/subjects/${subject.id}`, { method: "DELETE" });
      setMessage("Subject deleted.");
      await loadSubjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the subject.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Subjects</h2>
        {isAdmin && !formOpen && (
          <button type="button" className="portal-button" onClick={() => openForm()}>Add subject</button>
        )}
      </div>
      <p className="portal-muted">
        Core subjects are taken by every student. Electives are ticked on each student's record.
      </p>

      {formOpen && (
        <form className="portal-card portal-form portal-form--grid" onSubmit={handleSubmit}>
          <h3>{editingId ? "Edit subject" : "New subject"}</h3>
          <label className="portal-field">
            Name
            <input value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} required />
          </label>
          <label className="portal-field">
            Short code (optional)
            <input value={values.code} onChange={(e) => setValues({ ...values, code: e.target.value })} placeholder="e.g. BIO" />
          </label>
          <label className="portal-field portal-field--inline">
            <input type="checkbox" checked={values.isCore} onChange={(e) => setValues({ ...values, isCore: e.target.checked })} />
            Core subject (every student takes it)
          </label>
          {error && <p className="portal-error portal-form__note" role="alert">{error}</p>}
          <div className="portal-form__actions">
            <button className="portal-button" type="submit">{editingId ? "Save changes" : "Add subject"}</button>
            <button className="portal-button portal-button--light" type="button" onClick={() => setFormOpen(false)}>Cancel</button>
          </div>
        </form>
      )}

      {!formOpen && error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading subjects…</p>
      ) : subjects.length === 0 ? (
        <p className="portal-muted">No subjects yet.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Code</th>
                <th>Type</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s.id} className={formOpen && editingId === s.id ? "is-selected" : undefined}>
                  <td>{s.name}</td>
                  <td>{s.code}</td>
                  <td>{s.isCore ? "Core" : "Elective"}</td>
                  {isAdmin && (
                    <td className="portal-table__actions">
                      <button type="button" onClick={() => openForm(s)}>Edit</button>
                      <button type="button" className="danger" onClick={() => deleteSubject(s)}>Delete</button>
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

export default Subjects;
