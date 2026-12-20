// The school day's periods (lessons and breaks). Admins edit them; staff can view.
// Until the school's own bell times are entered, 8 lessons of 40 minutes are used.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Period } from "../../api/types";
import { useAuth } from "../../auth/authContext";

// New rows have no id until saved.
type Row = { id?: string; name: string; start: string; end: string; isBreak: boolean };

const BellTimes = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ periods: Period[] }>("/timetable/periods")
      .then((data) => setRows(data.periods))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the bell times."))
      .finally(() => setLoading(false));
  }, []);

  const updateRow = (index: number, changes: Partial<Row>) => {
    setRows(rows.map((r, i) => (i === index ? { ...r, ...changes } : r)));
  };

  // A new period starts where the last one ends.
  const addRow = () => {
    const last = rows[rows.length - 1];
    setRows([...rows, { name: "", start: last?.end ?? "08:00", end: last?.end ?? "08:40", isBreak: false }]);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string; periods: Period[] }>("/timetable/periods", {
        method: "PUT",
        body: { periods: rows },
      });
      setRows(data.periods);
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the bell times.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2>Bell Times</h2>
      <p className="portal-muted">
        The periods of the school day, used by every class timetable. Breaks have no lessons.
        {isAdmin && " Changing a period's times keeps the lessons in it; a period with lessons can't be removed."}
      </p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : (
        <>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Starts</th>
                  <th>Ends</th>
                  <th>Break</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) =>
                  isAdmin ? (
                    <tr key={r.id ?? `new-${i}`}>
                      <td>
                        <input value={r.name} onChange={(e) => updateRow(i, { name: e.target.value })} aria-label="Period name" placeholder="e.g. Lesson 9" />
                      </td>
                      <td>
                        <input type="time" value={r.start} onChange={(e) => updateRow(i, { start: e.target.value })} aria-label={`${r.name} starts`} />
                      </td>
                      <td>
                        <input type="time" value={r.end} onChange={(e) => updateRow(i, { end: e.target.value })} aria-label={`${r.name} ends`} />
                      </td>
                      <td>
                        <input type="checkbox" checked={r.isBreak} onChange={(e) => updateRow(i, { isBreak: e.target.checked })} aria-label={`${r.name} is a break`} />
                      </td>
                      <td className="portal-table__actions">
                        <button type="button" className="danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={r.id}>
                      <td>{r.name}</td>
                      <td>{r.start}</td>
                      <td>{r.end}</td>
                      <td>{r.isBreak ? "Yes" : ""}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          {isAdmin && (
            <div className="portal-form__actions">
              <button type="button" className="portal-button" onClick={save} disabled={saving}>
                {saving ? "Saving…" : "Save bell times"}
              </button>
              <button type="button" className="portal-button portal-button--light" onClick={addRow}>Add period</button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default BellTimes;
