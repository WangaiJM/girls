// The grading scale: which percentage gets which CBC level and points.
// Admins can edit it (e.g. once the school confirms its own scale); staff can view it.
import { useEffect, useState } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { Band } from "../../api/types";
import { useAuth } from "../../auth/authContext";

// Bands as typed in the form (numbers kept as text while editing).
type BandRow = { code: string; label: string; min: string; points: string };

const toRows = (bands: Band[]): BandRow[] =>
  bands.map((b) => ({ code: b.code, label: b.label ?? "", min: String(b.min), points: String(b.points) }));

const GradingScale = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [bands, setBands] = useState<Band[]>([]);
  const [rows, setRows] = useState<BandRow[]>([]);
  const [isDefault, setIsDefault] = useState(true);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  type ScaleResponse = { bands: Band[]; isDefault: boolean; message?: string };

  const showScale = (data: ScaleResponse) => {
    setBands(data.bands);
    setIsDefault(data.isDefault);
  };

  useEffect(() => {
    api<ScaleResponse>("/results/scale")
      .then((data) => {
        setBands(data.bands);
        setIsDefault(data.isDefault);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the grading scale."));
  }, []);

  const startEditing = () => {
    setRows(toRows(bands));
    setEditing(true);
    setMessage("");
    setError("");
  };

  const updateRow = (index: number, field: keyof BandRow, value: string) => {
    setRows(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const save = async () => {
    setError("");
    setFieldErrors([]);
    try {
      const data = await api<ScaleResponse>("/results/scale", {
        method: "PUT",
        body: {
          bands: rows.map((r) => ({ code: r.code, label: r.label, min: Number(r.min), points: Number(r.points) })),
        },
      });
      showScale(data);
      setEditing(false);
      setMessage(data.message ?? "Saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      if (err instanceof ApiRequestError) setFieldErrors([...new Set(err.details.map((d) => d.message))]);
    }
  };

  const resetToDefault = async () => {
    if (!window.confirm("Go back to the standard CBC scale? Your changes to the scale will be lost.")) return;
    try {
      const data = await api<ScaleResponse>("/results/scale", { method: "DELETE" });
      showScale(data);
      setEditing(false);
      setMessage(data.message ?? "Reset.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Grading Scale</h2>
        {isAdmin && !editing && (
          <div className="portal-heading__side">
            {!isDefault && (
              <button type="button" className="portal-button portal-button--light" onClick={resetToDefault}>
                Reset to CBC default
              </button>
            )}
            <button type="button" className="portal-button" onClick={startEditing}>Edit scale</button>
          </div>
        )}
      </div>
      {/* Only admins change the scale, so only they need the note on how it applies. */}
      {isAdmin && (
        <p className="portal-muted">
          {isDefault
            ? "This is the standard 8-level CBC scale. Edit it if the school uses a different one."
            : "This is the school's own scale."}{" "}
          Percentages are rounded to the nearest whole number before the level is looked up. Changes apply to all
          report cards straight away.
        </p>
      )}

      {error && (
        <div className="portal-error" role="alert">
          {error}
          {fieldErrors.length > 0 && (
            <ul>
              {fieldErrors.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </div>
      )}
      {message && <p className="portal-success">{message}</p>}

      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead>
            <tr>
              <th>Level</th>
              <th>Description</th>
              <th>From %</th>
              {!editing && <th>To %</th>}
              <th>Points</th>
              {editing && <th></th>}
            </tr>
          </thead>
          <tbody>
            {editing
              ? rows.map((row, i) => (
                  <tr key={i}>
                    <td><input value={row.code} onChange={(e) => updateRow(i, "code", e.target.value)} aria-label="Level" size={5} /></td>
                    <td><input value={row.label} onChange={(e) => updateRow(i, "label", e.target.value)} aria-label="Description" /></td>
                    <td><input type="number" value={row.min} onChange={(e) => updateRow(i, "min", e.target.value)} aria-label="From %" min="0" max="100" /></td>
                    <td><input type="number" value={row.points} onChange={(e) => updateRow(i, "points", e.target.value)} aria-label="Points" min="0" /></td>
                    <td className="portal-table__actions">
                      <button type="button" className="danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
                    </td>
                  </tr>
                ))
              : bands.map((b, i) => (
                  <tr key={b.code + b.min}>
                    <td><strong>{b.code}</strong></td>
                    <td>{b.label}</td>
                    <td>{b.min}</td>
                    {/* A band runs up to just below the next band's start (the top band to 100). */}
                    <td>{i === 0 ? 100 : bands[i - 1].min - 1}</td>
                    <td>{b.points}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="portal-form__actions">
          <button type="button" className="portal-button portal-button--light" onClick={() => setRows([...rows, { code: "", label: "", min: "", points: "" }])}>
            Add band
          </button>
          <button type="button" className="portal-button" onClick={save}>Save scale</button>
          <button type="button" className="portal-button portal-button--light" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
};

export default GradingScale;
