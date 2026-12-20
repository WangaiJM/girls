// CATs and exams that marks are entered for. Admins add them, set their weight in the
// term result, and release them so students and parents can see the marks. Staff can view.
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { Assessment, AssessmentType } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { currentYear, grades } from "../students/studentOptions";
import { typeNames } from "./resultOptions";

const emptyForm = {
  name: "",
  type: "cat" as AssessmentType,
  year: String(currentYear),
  term: "1",
  grades: [10, 11, 12],
  outOf: "100",
  weight: "30",
};

const Assessments = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [values, setValues] = useState(emptyForm);

  const loadAssessments = async () => {
    const data = await api<{ assessments: Assessment[] }>("/results/assessments");
    setAssessments(data.assessments);
  };

  useEffect(() => {
    api<{ assessments: Assessment[] }>("/results/assessments")
      .then((data) => setAssessments(data.assessments))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load assessments."))
      .finally(() => setLoading(false));
  }, []);

  const showError = (err: unknown, fallback: string) => {
    setError(err instanceof Error ? err.message : fallback);
    setFieldErrors(err instanceof ApiRequestError ? err.details.map((d) => d.message) : []);
  };

  const openForm = (a?: Assessment) => {
    setEditingId(a?.id ?? "");
    setValues(
      a
        ? { name: a.name, type: a.type, year: String(a.year), term: String(a.term), grades: a.grades, outOf: String(a.outOf), weight: String(a.weight) }
        : emptyForm,
    );
    setFormOpen(true);
    setError("");
    setFieldErrors([]);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleGrade = (grade: number) => {
    const chosen = values.grades.includes(grade) ? values.grades.filter((g) => g !== grade) : [...values.grades, grade].sort();
    setValues({ ...values, grades: chosen });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setFieldErrors([]);
    const body = {
      ...values,
      year: Number(values.year),
      term: Number(values.term),
      outOf: Number(values.outOf),
      weight: Number(values.weight),
    };
    try {
      if (editingId) await api(`/results/assessments/${editingId}`, { method: "PATCH", body });
      else await api("/results/assessments", { method: "POST", body });
      setMessage(editingId ? "Assessment saved." : `${values.name.trim()} added. Teachers can now enter marks for it.`);
      setFormOpen(false);
      await loadAssessments();
    } catch (err) {
      showError(err, "Could not save the assessment.");
    }
  };

  const toggleRelease = async (a: Assessment) => {
    const question = a.released
      ? `Hide ${a.name} from students and parents again? Teachers will be able to change marks again.`
      : `Release ${a.name}? Students and parents will see these marks, and teachers can no longer change them.`;
    if (!window.confirm(question)) return;
    setError("");
    setMessage("");
    try {
      await api(`/results/assessments/${a.id}`, { method: "PATCH", body: { released: !a.released } });
      setMessage(a.released ? `${a.name} is hidden again.` : `${a.name} released.`);
      await loadAssessments();
    } catch (err) {
      showError(err, "Could not update the assessment.");
    }
  };

  const deleteAssessment = async (a: Assessment) => {
    if (!window.confirm(`Delete ${a.name}?`)) return;
    setError("");
    setMessage("");
    try {
      await api(`/results/assessments/${a.id}`, { method: "DELETE" });
      setMessage("Assessment deleted.");
      await loadAssessments();
    } catch (err) {
      showError(err, "Could not delete the assessment.");
    }
  };

  // Group by year and term, newest first (the list already comes sorted that way).
  const groups: { key: string; title: string; items: Assessment[] }[] = [];
  for (const a of assessments) {
    const key = `${a.year}-${a.term}`;
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, title: `${a.year} · Term ${a.term}`, items: [] };
      groups.push(group);
    }
    group.items.push(a);
  }

  return (
    <div>
      <div className="portal-heading">
        <h2>Assessments</h2>
        {isAdmin && !formOpen && (
          <button type="button" className="portal-button" onClick={() => openForm()}>Add assessment</button>
        )}
      </div>
      <p className="portal-muted">
        A subject's term result is the weighted average of the term's assessments, e.g. two CATs at 15% each and the
        end-of-term exam at 70%. Marks stay hidden from students and parents until the assessment is released.
      </p>

      {formOpen && (
        <form className="portal-card portal-form portal-form--grid" onSubmit={handleSubmit}>
          <h3>{editingId ? "Edit assessment" : "New assessment"}</h3>
          <label className="portal-field">
            Name
            <input value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} placeholder="e.g. Term 1 CAT 1" required />
          </label>
          <label className="portal-field">
            Type
            <select value={values.type} onChange={(e) => setValues({ ...values, type: e.target.value as AssessmentType })}>
              {Object.entries(typeNames).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="portal-field">
            Year
            <input type="number" value={values.year} onChange={(e) => setValues({ ...values, year: e.target.value })} required />
          </label>
          <label className="portal-field">
            Term
            <select value={values.term} onChange={(e) => setValues({ ...values, term: e.target.value })}>
              <option value="1">Term 1</option>
              <option value="2">Term 2</option>
              <option value="3">Term 3</option>
            </select>
          </label>
          <label className="portal-field">
            Marked out of
            <input type="number" min="1" value={values.outOf} onChange={(e) => setValues({ ...values, outOf: e.target.value })} required />
          </label>
          <label className="portal-field">
            Weight in the term result (%)
            <input type="number" min="1" max="100" value={values.weight} onChange={(e) => setValues({ ...values, weight: e.target.value })} required />
          </label>
          <fieldset className="portal-checkboxes portal-form__note">
            <legend>Grades sitting it</legend>
            {grades.map((g) => (
              <label key={g}>
                <input type="checkbox" checked={values.grades.includes(g)} onChange={() => toggleGrade(g)} />
                Grade {g}
              </label>
            ))}
          </fieldset>

          {error && (
            <div className="portal-error portal-form__note" role="alert">
              {error}
              {fieldErrors.length > 0 && (
                <ul>
                  {fieldErrors.map((m) => <li key={m}>{m}</li>)}
                </ul>
              )}
            </div>
          )}
          <div className="portal-form__actions">
            <button className="portal-button" type="submit">{editingId ? "Save changes" : "Add assessment"}</button>
            <button className="portal-button portal-button--light" type="button" onClick={() => setFormOpen(false)}>Cancel</button>
          </div>
        </form>
      )}

      {!formOpen && error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading assessments…</p>
      ) : groups.length === 0 ? (
        <p className="portal-muted">No assessments yet.</p>
      ) : (
        groups.map((group) => {
          const totalWeight = group.items.reduce((sum, a) => sum + a.weight, 0);
          return (
            <div key={group.key}>
              <div className="portal-heading portal-heading--section">
                <h3>{group.title}</h3>
                <span className="portal-muted">
                  Weights add up to {totalWeight}%{totalWeight !== 100 && " (results are scaled to 100%)"}
                </span>
              </div>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Type</th>
                      <th>Grades</th>
                      <th>Out of</th>
                      <th>Weight</th>
                      <th>Marks entered</th>
                      <th>Status</th>
                      {isAdmin && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((a) => (
                      <tr key={a.id} className={formOpen && editingId === a.id ? "is-selected" : undefined}>
                        <td>{a.name}</td>
                        <td>{typeNames[a.type]}</td>
                        <td>{a.grades.join(", ")}</td>
                        <td>{a.outOf}</td>
                        <td>{a.weight}%</td>
                        <td>{a.markCount}</td>
                        <td>
                          <span className={`portal-status ${a.released ? "portal-status--live" : "portal-status--scheduled"}`}>
                            {a.released ? "Released" : "Not released"}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="portal-table__actions">
                            <button type="button" onClick={() => toggleRelease(a)}>{a.released ? "Unrelease" : "Release"}</button>
                            <button type="button" onClick={() => openForm(a)}>Edit</button>
                            <button type="button" className="danger" onClick={() => deleteAssessment(a)}>Delete</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

export default Assessments;
