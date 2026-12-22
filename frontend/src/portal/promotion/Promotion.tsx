// Year-end promotion (admin only). Pick the year that is ending, preview where every student goes,
// tick anyone repeating a grade, then promote. Past promotions are listed below and the latest can be undone.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/authContext";
import type { PromotionAction, PromotionEntry, PromotionPlan, PromotionRun, SchoolClass } from "../../api/types";
import { currentYear } from "../students/studentOptions";

const actionNames: Record<PromotionAction, string> = {
  promoted: "Moves up",
  repeated: "Repeats",
  graduated: "Graduates",
};

// Reuses the coloured status pills: green, amber, grey.
const actionClass: Record<PromotionAction, string> = {
  promoted: "portal-status portal-status--live",
  repeated: "portal-status portal-status--scheduled",
  graduated: "portal-status",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}

function countText(counts: Record<PromotionAction, number>) {
  return `${counts.promoted} moved up · ${counts.repeated} repeating · ${counts.graduated} graduated`;
}

const Promotion = () => {
  const { user } = useAuth();
  const [years, setYears] = useState<number[]>([]);
  const [fromYear, setFromYear] = useState("");
  const [repeatIds, setRepeatIds] = useState<string[]>([]);
  const [plan, setPlan] = useState<PromotionPlan | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [running, setRunning] = useState(false);

  const [runs, setRuns] = useState<PromotionRun[]>([]);
  const [openRunId, setOpenRunId] = useState("");
  const [runEntries, setRunEntries] = useState<PromotionEntry[]>([]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // The years that have classes; start on this year if it has any, else the latest.
  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => {
        const found = [...new Set(data.classes.map((c) => c.year))].sort((a, b) => b - a);
        setYears(found);
        setFromYear(String(found.includes(currentYear) ? currentYear : (found[0] ?? "")));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load classes."));
  }, []);

  useEffect(() => {
    api<{ runs: PromotionRun[] }>("/promotion/runs")
      .then((data) => setRuns(data.runs))
      .catch(() => setRuns([]));
  }, []);

  const loadRuns = async () => {
    const data = await api<{ runs: PromotionRun[] }>("/promotion/runs");
    setRuns(data.runs);
  };

  const loadPreview = async (year: string, repeat: string[]) => {
    setPreviewing(true);
    setError("");
    try {
      setPlan(await api<PromotionPlan>("/promotion/preview", { method: "POST", body: { fromYear: Number(year), repeatIds: repeat } }));
    } catch (err) {
      setPlan(null);
      setError(err instanceof Error ? err.message : "Could not prepare the preview.");
    } finally {
      setPreviewing(false);
    }
  };

  const changeYear = (year: string) => {
    setFromYear(year);
    setRepeatIds([]);
    setPlan(null);
  };

  // Ticking "repeats" asks the server again, so the preview always shows exactly what will happen.
  const toggleRepeat = (studentId: string) => {
    const next = repeatIds.includes(studentId) ? repeatIds.filter((id) => id !== studentId) : [...repeatIds, studentId];
    setRepeatIds(next);
    void loadPreview(fromYear, next);
  };

  const runPromotion = async () => {
    if (!plan) return;
    const sure = window.confirm(
      `Promote ${plan.rows.length} students from ${plan.fromYear} to ${plan.toYear}?\n\n` +
        "Graduates' logins will be switched off. Only the super admin can undo it afterwards.",
    );
    if (!sure) return;

    setRunning(true);
    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string }>("/promotion/run", {
        method: "POST",
        body: { fromYear: plan.fromYear, repeatIds },
      });
      setMessage(data.message);
      setPlan(null);
      setRepeatIds([]);
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run the promotion.");
    } finally {
      setRunning(false);
    }
  };

  const toggleRunDetails = async (run: PromotionRun) => {
    if (openRunId === run.id) {
      setOpenRunId("");
      return;
    }
    try {
      const data = await api<{ entries: PromotionEntry[] }>(`/promotion/runs/${run.id}`);
      setRunEntries(data.entries);
      setOpenRunId(run.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that promotion.");
    }
  };

  const undoRun = async (run: PromotionRun) => {
    const sure = window.confirm(
      `Undo the ${run.fromYear} → ${run.toYear} promotion?\n\n` +
        "Every student goes back to the grade, class and status she had before, and graduates' logins are " +
        "switched back on. Changes made to these students since then (such as a new class) will be overwritten.",
    );
    if (!sure) return;

    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string }>(`/promotion/runs/${run.id}/undo`, { method: "POST" });
      setMessage(data.message);
      setPlan(null);
      setOpenRunId("");
      await loadRuns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo the promotion.");
    }
  };

  const counts = { promoted: 0, repeated: 0, graduated: 0 };
  for (const row of plan?.rows ?? []) counts[row.action] += 1;

  return (
    <div>
      <div className="portal-heading">
        <h2>Year-End Promotion</h2>
      </div>
      <p className="portal-muted">
        At the end of the school year, move everyone in that year's classes on: Grade 10 to 11, Grade 11 to 12,
        and Grade 12 students graduate. Each student keeps her stream, and next year's classes are created if
        they don't exist yet.
      </p>

      <div className="portal-card portal-form">
        <label className="portal-field portal-field--inline">
          School year that is ending
          <select value={fromYear} onChange={(e) => changeYear(e.target.value)}>
            {years.length === 0 && <option value="">No classes yet</option>}
            {years.map((y) => (
              <option key={y} value={y}>{y} → {y + 1}</option>
            ))}
          </select>
        </label>
        <div className="portal-form__actions">
          <button
            type="button"
            className="portal-button"
            disabled={!fromYear || previewing}
            onClick={() => loadPreview(fromYear, repeatIds)}
          >
            {previewing ? "Preparing…" : plan ? "Refresh preview" : "Preview"}
          </button>
        </div>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {plan && (
        <section>
          <h3 className="portal-heading--section">
            Preview: {plan.fromYear} → {plan.toYear}
          </h3>

          {plan.alreadyRunAt && (
            <p className="portal-notice">
              The {plan.fromYear} classes were already promoted on {formatDate(plan.alreadyRunAt)}. To run it again,
              the super admin must first undo that promotion below.
            </p>
          )}

          {plan.missed.length > 0 && (
            <div className="portal-notice">
              <p>
                <strong>{plan.missed.length} active student{plan.missed.length === 1 ? " is" : "s are"} not included</strong>{" "}
                because she has no class, or is still in a class from before {plan.fromYear}. Put them in a{" "}
                {plan.fromYear} class first if they should move up:
              </p>
              <ul>
                {plan.missed.map((s) => (
                  <li key={s.studentId}>
                    <Link to={`/portal/students/${s.studentId}`}>{s.name}</Link> ({s.admissionNo}, Grade {s.grade})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {plan.newClasses.length > 0 && (
            <p className="portal-notice">
              These {plan.toYear} classes will be created: {plan.newClasses.map((c) => c.name).join(", ")}. Add class
              teachers and subject teachers to them afterwards.
            </p>
          )}

          {plan.rows.length === 0 ? (
            <p className="portal-muted">There are no active students in the {plan.fromYear} classes.</p>
          ) : (
            <>
              <p>
                <strong>{plan.rows.length} students:</strong> {countText(counts)}. Tick "Repeats" for anyone staying
                in her grade.
              </p>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Now</th>
                      <th>Repeats</th>
                      <th>Next year</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.rows.map((row) => (
                      <tr key={row.studentId}>
                        <td>
                          {row.name}
                          <br />
                          <small className="portal-muted">{row.admissionNo}</small>
                        </td>
                        <td>{row.fromClassName}</td>
                        <td>
                          <input
                            type="checkbox"
                            checked={repeatIds.includes(row.studentId)}
                            disabled={previewing || running}
                            onChange={() => toggleRepeat(row.studentId)}
                            aria-label={`${row.name} repeats Grade ${row.fromGrade}`}
                          />
                        </td>
                        <td>
                          <span className={actionClass[row.action]}>{actionNames[row.action]}</span>{" "}
                          {row.toClassName ?? "Leaves school, login switched off"}
                          {row.toClassIsNew && <small className="portal-muted"> (new class)</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="portal-form__actions">
                <button
                  type="button"
                  className="portal-button"
                  disabled={running || previewing || !!plan.alreadyRunAt}
                  onClick={runPromotion}
                >
                  {running ? "Promoting…" : `Promote ${plan.rows.length} students`}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <h3 className="portal-heading--section">Past promotions</h3>
      {runs.length === 0 ? (
        <p className="portal-muted">No promotions yet.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Years</th>
                <th>Done</th>
                <th>Students</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className={openRunId === run.id ? "is-selected" : undefined}>
                  <td>{run.fromYear} → {run.toYear}</td>
                  <td>
                    {formatDate(run.createdAt)}
                    {run.runBy && <><br /><small className="portal-muted">by {run.runBy}</small></>}
                  </td>
                  <td>{countText(run.counts)}</td>
                  <td>
                    {run.undoneAt ? (
                      <>
                        <span className="portal-status">Undone</span>
                        <br />
                        <small className="portal-muted">
                          {formatDate(run.undoneAt)}{run.undoneBy && ` by ${run.undoneBy}`}
                        </small>
                      </>
                    ) : (
                      <span className="portal-status portal-status--live">Applied</span>
                    )}
                  </td>
                  <td className="portal-table__actions">
                    <button type="button" onClick={() => toggleRunDetails(run)}>
                      {openRunId === run.id ? "Hide" : "View"}
                    </button>
                    {run.canUndo && user?.isSuperAdmin && (
                      <button type="button" className="danger" onClick={() => undoRun(run)}>Undo</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openRunId && (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>From</th>
                <th>To</th>
              </tr>
            </thead>
            <tbody>
              {runEntries.map((e) => (
                <tr key={e.studentId}>
                  <td>
                    {e.name}
                    <br />
                    <small className="portal-muted">{e.admissionNo}</small>
                  </td>
                  <td>{e.fromClassName}</td>
                  <td>
                    <span className={actionClass[e.action]}>{actionNames[e.action]}</span>{" "}
                    {e.action === "graduated" ? (e.loginDeactivated ? "Login switched off" : "") : e.toClassName}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Promotion;
