// Class marks report (broadsheet): every student × subject for one class, for one assessment
// or a whole term, with totals, means and positions. Admins and staff; prints on a landscape
// page and downloads as CSV for Excel.
import { useEffect, useState } from "react";
import { api, downloadApiFile } from "../../api/client";
import type { Assessment, Broadsheet, SchoolClass } from "../../api/types";
import Letterhead from "../Letterhead";
import PrintButton from "../PrintButton";
import { broadsheetCsv, downloadFile } from "./resultOptions";

// The choice is "term:2" (every assessment that term) or "a:<assessment id>".
const ClassMarksReport = () => {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [classId, setClassId] = useState("");
  const [choice, setChoice] = useState("");
  const [sheet, setSheet] = useState<Broadsheet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [makingCards, setMakingCards] = useState(false);

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the classes."));
    api<{ assessments: Assessment[] }>("/results/assessments")
      .then((data) => setAssessments(data.assessments))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the assessments."));
  }, []);

  // The assessments this class sits (its year and grade), and the terms they fall in, newest first.
  const classFor = (id: string) => classes.find((c) => c.id === id);
  const assessmentsFor = (schoolClass?: SchoolClass) =>
    schoolClass ? assessments.filter((a) => a.year === schoolClass.year && a.grades.includes(schoolClass.grade)) : [];
  const termsOf = (list: Assessment[]) => [...new Set(list.map((a) => a.term))].sort((a, b) => b - a);

  const chosenClass = classFor(classId);
  const classAssessments = assessmentsFor(chosenClass);
  const terms = termsOf(classAssessments);

  // Picking a class opens its latest term straight away.
  const pickClass = (id: string) => {
    const latest = termsOf(assessmentsFor(classFor(id)))[0];
    setClassId(id);
    setChoice(latest ? `term:${latest}` : "");
    setSheet(null);
    setError("");
    setLoading(Boolean(id && latest));
  };

  const pickChoice = (value: string) => {
    setChoice(value);
    setSheet(null);
    setError("");
    setLoading(Boolean(value));
  };

  useEffect(() => {
    if (!classId || !choice) return;
    const [kind, value] = choice.split(":");
    const params = new URLSearchParams({ classId, [kind === "term" ? "term" : "assessmentId"]: value });
    let current = true; // ignore a slow reply once another class or term has been picked
    api<Broadsheet>(`/results/broadsheet?${params.toString()}`)
      .then((data) => current && setSheet(data))
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not load the marks report."))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [classId, choice]);

  const what = sheet
    ? choice.startsWith("term:")
      ? `Term ${sheet.term}, ${sheet.year} · all assessments`
      : `${sheet.assessments[0]?.name ?? ""} (Term ${sheet.term}, ${sheet.year})`
    : "";

  const download = () => {
    if (!sheet) return;
    const name = `marks-report-${sheet.className}-${choice.startsWith("term:") ? `term-${sheet.term}` : sheet.assessments[0]?.name}`;
    const fileName = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.csv`;
    // The byte-order mark makes Excel read the file as UTF-8 (names with accents).
    downloadFile(fileName, `\uFEFF${broadsheetCsv(sheet)}`, "text/csv");
  };

  // Every student's report card for the term, a page each, in one PDF for printing.
  const downloadCards = async () => {
    if (!sheet) return;
    setMakingCards(true);
    setError("");
    try {
      await downloadApiFile(`/results/report-cards/pdf?${new URLSearchParams({ classId, term: String(sheet.term) }).toString()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make the report cards.");
    } finally {
      setMakingCards(false);
    }
  };

  const unreleased = sheet?.assessments.filter((a) => !a.released) ?? [];
  const hasResults = Boolean(sheet && sheet.summary.ranked > 0);

  return (
    <div>
      <div className="portal-heading no-print">
        <h2>Class Marks Report</h2>
        {hasResults && (
          <span className="portal-heading__side">
            {choice.startsWith("term:") && (
              <button type="button" className="portal-button portal-button--light" onClick={downloadCards} disabled={makingCards}>
                {makingCards ? "Making report cards…" : "Report cards (PDF)"}
              </button>
            )}
            <button type="button" className="portal-button portal-button--light" onClick={download}>
              Download CSV
            </button>
            <PrintButton />
          </span>
        )}
      </div>

      <div className="portal-toolbar no-print">
        <select value={classId} onChange={(e) => pickClass(e.target.value)} aria-label="Class">
          <option value="">Choose a class…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
        <select value={choice} onChange={(e) => pickChoice(e.target.value)} aria-label="Term or assessment" disabled={!classId || terms.length === 0}>
          {terms.length === 0 && <option value="">{classId ? "No assessments for this class" : "Term or assessment…"}</option>}
          {terms.map((t) => (
            <optgroup key={t} label={`Term ${t}`}>
              <option value={`term:${t}`}>Term {t}: all assessments</option>
              {classAssessments
                .filter((a) => a.term === t)
                .map((a) => (
                  <option key={a.id} value={`a:${a.id}`}>{a.name}{a.released ? "" : " (not released)"}</option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {loading && <p className="portal-muted">Loading marks…</p>}

      {sheet && (
        <section className="broadsheet-sheet">
          <Letterhead title={`Marks Report · ${sheet.className}`} note={what} printOnly />
          <h3 className="no-print">{sheet.className} · {what}</h3>

          {unreleased.length > 0 && (
            <p className="portal-notice no-print">
              Includes marks not yet released to students and parents: {unreleased.map((a) => a.name).join(", ")}.
            </p>
          )}

          {sheet.rows.length === 0 ? (
            <p className="portal-muted">No students in this class.</p>
          ) : (
            <>
              <p className="broadsheet__summary">
                {sheet.summary.students} student{sheet.summary.students === 1 ? "" : "s"}
                {sheet.summary.ranked < sheet.summary.students && `, ${sheet.summary.ranked} with marks`}
                {sheet.summary.mean !== null && (
                  <>
                    {" "}· Class mean <strong>{sheet.summary.mean}% {sheet.summary.level}</strong>
                    {" "}·{" "}
                    {sheet.summary.levelCounts
                      .filter((l) => l.count > 0)
                      .map((l) => `${l.code}: ${l.count}`)
                      .join(", ")}
                  </>
                )}
              </p>

              <div className="portal-table-wrap">
                <table className="portal-table broadsheet">
                  <thead>
                    <tr>
                      <th>Pos.</th>
                      <th>Adm. no.</th>
                      <th>Name</th>
                      {sheet.subjects.map((s) => (
                        <th key={s.id} title={s.name} className="broadsheet__num">{s.code || s.name}</th>
                      ))}
                      <th className="broadsheet__num" title="Subjects with a result">Subj.</th>
                      <th className="broadsheet__num">Total</th>
                      <th className="broadsheet__num">Mean %</th>
                      <th>Level</th>
                      <th className="broadsheet__num" title="Mean points">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.rows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.position ?? "–"}</td>
                        <td className="broadsheet__nowrap">{r.admissionNo}</td>
                        <td className="broadsheet__nowrap">
                          {r.name}
                          {(r.status === "left" || r.status === "transferred") && <small> ({r.status})</small>}
                        </td>
                        {r.cells.map((c, i) => (
                          <td key={sheet.subjects[i].id} className="broadsheet__num">
                            {c === null ? "" : c.percent === null ? "–" : (
                              <>
                                {Math.round(c.percent)}
                                <small className="broadsheet__level">{c.level}</small>
                              </>
                            )}
                          </td>
                        ))}
                        <td className="broadsheet__num">{r.subjectsGraded || "–"}</td>
                        <td className="broadsheet__num">{r.total === null ? "–" : Math.round(r.total)}</td>
                        <td className="broadsheet__num"><strong>{r.mean ?? "–"}</strong></td>
                        <td><strong>{r.level ?? "–"}</strong></td>
                        <td className="broadsheet__num">{r.meanPoints ?? "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={3}>Subject mean</th>
                      {sheet.subjects.map((s) => (
                        <th key={s.id} className="broadsheet__num">
                          {s.mean === null ? "–" : (
                            <>
                              {s.mean}
                              <small className="broadsheet__level">{s.level}</small>
                            </>
                          )}
                        </th>
                      ))}
                      <th></th>
                      <th></th>
                      <th className="broadsheet__num">{sheet.summary.mean ?? "–"}</th>
                      <th>{sheet.summary.level ?? "–"}</th>
                      <th></th>
                    </tr>
                    <tr>
                      <th colSpan={3}>Marks entered</th>
                      {sheet.subjects.map((s) => (
                        <th key={s.id} className="broadsheet__num">{s.graded}/{s.takers}</th>
                      ))}
                      <th colSpan={5}></th>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <p className="portal-muted report-key">
                {choice.startsWith("term:")
                  ? "Each subject shows the term %, the weighted average of the term's assessments, as on the report card. "
                  : `Each subject shows the % scored (marked out of ${sheet.assessments[0]?.outOf}). `}
                Positions are by mean %, so students taking different electives compare fairly; equal means share a
                position. – means no mark; an empty box means she doesn't take the subject. Levels:{" "}
                {sheet.bands.map((b, i) => `${b.code} ${b.min}–${i === 0 ? 100 : sheet.bands[i - 1].min - 1}%`).join(", ")}.
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default ClassMarksReport;
