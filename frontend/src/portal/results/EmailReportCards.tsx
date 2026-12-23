// Email Report Cards (admins): tell parents that a term's report card is ready, for one class
// or the whole school. The email links to Results in the portal; no marks are in the email.
// Only classes with a released assessment that term are emailed.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Assessment, ReportEmailPreview, ReportMailing, SchoolClass } from "../../api/types";
import { formatDateTime } from "../../utils/date";

// e.g. "40 sent · 3 waiting · 1 failed". Big mailings go out over a few hours (hourly limit).
function progressText(m: ReportMailing) {
  const p = m.progress;
  if (!p) return `${m.emails} queued`;
  const parts = [`${p.sent} sent`];
  if (p.waiting) parts.push(`${p.waiting} waiting`);
  if (p.failed) parts.push(`${p.failed} failed`);
  if (p.bounced) parts.push(`${p.bounced} bounced`);
  return parts.join(" · ");
}

const EmailReportCards = () => {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [mailings, setMailings] = useState<ReportMailing[]>([]);
  const [picked, setPicked] = useState(""); // "2027-1"; empty = the default below
  const [classId, setClassId] = useState(""); // empty = whole school
  const [preview, setPreview] = useState<ReportEmailPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [reload, setReload] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ assessments: Assessment[] }>("/results/assessments")
      .then((data) => setAssessments(data.assessments))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the assessments."));
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the classes."));
  }, []);

  useEffect(() => {
    api<{ mailings: ReportMailing[] }>("/results/report-emails")
      .then((data) => setMailings(data.mailings))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the earlier mailings."));
  }, [reload]);

  // Every term that has assessments, newest first, and whether any of its results are released.
  const terms = [...new Set(assessments.map((a) => `${a.year}-${a.term}`))]
    .map((value) => {
      const [year, term] = value.split("-").map(Number);
      const released = assessments.some((a) => a.year === year && a.term === term && a.released);
      return { value, year, term, released };
    })
    .sort((a, b) => b.year - a.year || b.term - a.term);
  // Start on the newest term with released results.
  const chosen = terms.find((t) => t.value === picked) ?? terms.find((t) => t.released) ?? terms[0];
  const yearClasses = classes.filter((c) => c.year === chosen?.year).sort((a, b) => a.name.localeCompare(b.name));

  const chosenYear = chosen?.year;
  const chosenTerm = chosen?.term;
  useEffect(() => {
    if (!chosenYear || !chosenTerm) return;
    const params = new URLSearchParams({ year: String(chosenYear), term: String(chosenTerm) });
    if (classId) params.set("classId", classId);
    let current = true; // ignore a slow reply once another term or class has been picked
    api<ReportEmailPreview>(`/results/report-emails/preview?${params.toString()}`)
      .then((data) => current && setPreview(data))
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not check who would be emailed."))
      .finally(() => current && setLoadingPreview(false));
    return () => {
      current = false;
    };
  }, [chosenYear, chosenTerm, classId, reload]);

  const pick = (term: string, cls: string) => {
    setPicked(term);
    setClassId(cls);
    setPreview(null);
    setLoadingPreview(true);
    setError("");
    setMessage("");
  };

  const send = async () => {
    if (!preview || !chosen) return;
    const again = preview.earlier.length > 0 ? "\n\nSome of these parents were already emailed for this term." : "";
    const ok = window.confirm(
      `Email ${preview.totals.emails} parent${preview.totals.emails === 1 ? "" : "s"} that the Term ${preview.term}, ${preview.year} report card is ready (${preview.label})?${again}`,
    );
    if (!ok) return;
    setSending(true);
    setError("");
    setMessage("");
    try {
      const data = await api<{ message: string }>("/results/report-emails", {
        method: "POST",
        body: { year: chosen.year, term: chosen.term, classId: classId || undefined },
      });
      setMessage(data.message);
      setReload(reload + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the emails.");
    } finally {
      setSending(false);
    }
  };

  const unreleased = preview?.classes.filter((c) => !c.released) ?? [];

  return (
    <div>
      <h2>Email Report Cards</h2>
      <p className="portal-muted">
        Tell parents their daughter's report card is ready. The email links to Results in the portal, where they log in
        to see it and download the PDF; the marks themselves are not in the email. Only released results are shown to
        parents, so a class is emailed only once one of that term's assessments is released.
      </p>

      <div className="portal-toolbar">
        <select value={chosen?.value ?? ""} onChange={(e) => pick(e.target.value, "")} aria-label="Term" disabled={terms.length === 0}>
          {terms.length === 0 && <option value="">No assessments yet</option>}
          {terms.map((t) => (
            <option key={t.value} value={t.value}>
              {t.year} · Term {t.term}{t.released ? "" : " (not released)"}
            </option>
          ))}
        </select>
        <select value={classId} onChange={(e) => pick(chosen?.value ?? "", e.target.value)} aria-label="Class" disabled={!chosen}>
          <option value="">Whole school</option>
          {yearClasses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loadingPreview && <p className="portal-muted">Checking who would be emailed…</p>}
      {preview && !loadingPreview && (
        <div className="portal-card">
          <h3>{preview.label} · Term {preview.term}, {preview.year}</h3>

          {preview.classes.length === 0 ? (
            <p className="portal-muted">There are no classes for {preview.year}.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Results</th>
                    <th>Students</th>
                    <th>Parents reached for</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.classes.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.released ? "Released" : <span className="portal-muted">Not released, skipped</span>}</td>
                      <td>{c.released ? c.students : "–"}</td>
                      <td>{c.released ? c.reached : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {unreleased.length > 0 && unreleased.length < preview.classes.length && (
            <p className="portal-notice">
              {unreleased.length} class{unreleased.length === 1 ? " has" : "es have"} no released results this term and
              won't be emailed. Release them on the Assessments page first if they should be.
            </p>
          )}

          {preview.problems.length > 0 && (
            <details className="report-email__problems">
              <summary>
                {preview.problems.length} student{preview.problems.length === 1 ? "" : "s"} whose parents can't be emailed
              </summary>
              <ul>
                {preview.problems.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong> ({p.className}): {p.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {preview.earlier.length > 0 && (
            <div className="portal-notice">
              Already emailed for this term:
              <ul>
                {preview.earlier.map((m) => (
                  <li key={m.id}>
                    {m.label}, {formatDateTime(m.at)}{m.by ? ` by ${m.by}` : ""} ({m.emails} email{m.emails === 1 ? "" : "s"})
                  </li>
                ))}
              </ul>
              Sending again emails those parents again.
            </div>
          )}

          <p>
            <strong>
              {preview.totals.emails} parent{preview.totals.emails === 1 ? "" : "s"} will be emailed, for{" "}
              {preview.totals.students} student{preview.totals.students === 1 ? "" : "s"}.
            </strong>{" "}
            <span className="portal-muted">A parent with two daughters gets one email naming both.</span>
          </p>
          <button
            type="button"
            className="portal-button"
            onClick={send}
            disabled={sending || preview.totals.emails === 0}
          >
            {sending ? "Queuing emails…" : "Send emails"}
          </button>
        </div>
      )}

      <h3>Sent before</h3>
      {mailings.length === 0 ? (
        <p className="portal-muted">No report cards have been emailed yet.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Term</th>
                <th>Sent to</th>
                <th>Students</th>
                <th>Emails</th>
              </tr>
            </thead>
            <tbody>
              {mailings.map((m) => (
                <tr key={m.id}>
                  <td>
                    {formatDateTime(m.at)}
                    {m.by && <small className="remark-by">by {m.by}</small>}
                  </td>
                  <td>Term {m.term}, {m.year}</td>
                  <td>{m.label}</td>
                  <td>{m.students}</td>
                  <td>{progressText(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default EmailReportCards;
