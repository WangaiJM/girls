// Teachers enter one assessment's marks for a class and subject they teach.
// Admins can open any class and subject (e.g. to fix a mistake after release).
// A sheet can also be downloaded as CSV, filled in with Excel and uploaded: the upload only
// fills in the boxes, and the marks are saved with the usual Save button (same checks).
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Assessment, MarkSheet, SchoolClass, Subject, TeachingAssignment } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { bandFor, downloadFile, markSheetCsv, readMarksCsv, type MarkRow as Row, type MarksUpload } from "./resultOptions";

const EnterMarks = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [myTeaching, setMyTeaching] = useState<TeachingAssignment[]>([]); // staff
  const [classes, setClasses] = useState<SchoolClass[]>([]); // admin
  const [subjects, setSubjects] = useState<Subject[]>([]); // admin

  const [assessmentId, setAssessmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const [sheet, setSheet] = useState<MarkSheet | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [upload, setUpload] = useState<MarksUpload | null>(null); // summary of the last CSV upload

  useEffect(() => {
    api<{ assessments: Assessment[] }>("/results/assessments")
      .then((data) => setAssessments(data.assessments))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load assessments."));
  }, []);

  // Staff pick from the subjects they teach; admins pick any class and subject.
  useEffect(() => {
    if (isAdmin) {
      api<{ classes: SchoolClass[] }>("/classes").then((data) => setClasses(data.classes)).catch(() => setClasses([]));
      api<{ subjects: Subject[] }>("/subjects").then((data) => setSubjects(data.subjects)).catch(() => setSubjects([]));
    } else {
      api<{ assignments: TeachingAssignment[] }>("/subjects/assignments?mine=true")
        .then((data) => setMyTeaching(data.assignments))
        .catch(() => setMyTeaching([]));
    }
  }, [isAdmin]);

  const assessment = assessments.find((a) => a.id === assessmentId);
  // Only classes in a grade that sits the chosen assessment, in the same year.
  const fits = (grade: number, year: number) => !assessment || (assessment.grades.includes(grade) && assessment.year === year);
  const teachingChoices = myTeaching.filter((t) => fits(t.grade, t.year));
  const classChoices = classes.filter((c) => fits(c.grade, c.year));

  // Throw away unsaved typing? Ask first.
  const okToLeaveSheet = () => !unsaved || window.confirm("You have unsaved marks. Leave them without saving?");

  const clearSheet = () => {
    setSheet(null);
    setRows([]);
    setUnsaved(false);
    setMessage("");
    setError("");
    setUpload(null);
  };

  const choose = (next: { assessmentId?: string; classId?: string; subjectId?: string }) => {
    if (!okToLeaveSheet()) return;
    clearSheet();
    if (next.assessmentId !== undefined) setAssessmentId(next.assessmentId);
    if (next.classId !== undefined) setClassId(next.classId);
    if (next.subjectId !== undefined) setSubjectId(next.subjectId);
  };

  const openSheet = async () => {
    setError("");
    setMessage("");
    setUpload(null);
    try {
      const params = new URLSearchParams({ assessmentId, classId, subjectId });
      const data = await api<MarkSheet>(`/results/marks?${params.toString()}`);
      setSheet(data);
      setRows(
        data.students.map((s) => ({
          id: s.id,
          admissionNo: s.admissionNo,
          name: s.name,
          score: s.score === undefined ? "" : String(s.score),
          comment: s.comment ?? "",
        })),
      );
      setUnsaved(false);
    } catch (err) {
      setSheet(null);
      setError(err instanceof Error ? err.message : "Could not open the mark sheet.");
    }
  };

  const updateRow = (index: number, field: "score" | "comment", value: string) => {
    setRows(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
    setUnsaved(true);
    setMessage("");
  };

  const outOf = sheet?.assessment.outOf ?? 100;

  const downloadSheet = () => {
    if (!sheet) return;
    const name = `marks ${sheet.subjectName} ${sheet.className} ${sheet.assessment.name}`.replace(/[^\w\- ]+/g, "").trim();
    // The byte-order mark makes Excel read the names as UTF-8.
    downloadFile(`${name}.csv`, "\uFEFF" + markSheetCsv(rows, outOf), "text/csv");
  };

  const uploadCsv = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const result = readMarksCsv(await file.text(), rows, outOf);
      setRows(result.rows);
      setUpload(result);
      if (result.filled > 0 || result.rows.some((r, i) => r.comment !== rows[i].comment)) setUnsaved(true);
    } catch (err) {
      setUpload(null);
      setError(err instanceof Error ? err.message : "Could not read the file.");
    }
  };
  const badScore = (score: string) => score !== "" && (Number.isNaN(Number(score)) || Number(score) < 0 || Number(score) > outOf);

  const save = async () => {
    if (rows.some((r) => badScore(r.score))) {
      setError(`Fix the scores marked in red: each must be between 0 and ${outOf}.`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await api<{ message: string }>("/results/marks", {
        method: "PUT",
        body: {
          assessmentId,
          classId,
          subjectId,
          // An empty box clears that student's mark.
          marks: rows.map((r) => ({ studentId: r.id, score: r.score === "" ? null : Number(r.score), comment: r.comment })),
        },
      });
      setMessage(data.message);
      setUnsaved(false);
      setUpload(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the marks.");
    } finally {
      setSaving(false);
    }
  };

  const entered = rows.filter((r) => r.score !== "").length;

  return (
    <div>
      <h2>Enter Marks</h2>

      <div className="portal-toolbar">
        <select value={assessmentId} onChange={(e) => choose({ assessmentId: e.target.value, classId: "", subjectId: "" })} aria-label="Assessment">
          <option value="">Choose an assessment…</option>
          {assessments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.year} T{a.term} · {a.name}{a.released ? " (released)" : ""}
            </option>
          ))}
        </select>

        {isAdmin ? (
          <>
            <select value={classId} onChange={(e) => choose({ classId: e.target.value })} aria-label="Class" disabled={!assessmentId}>
              <option value="">Class…</option>
              {classChoices.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
              ))}
            </select>
            <select value={subjectId} onChange={(e) => choose({ subjectId: e.target.value })} aria-label="Subject" disabled={!assessmentId}>
              <option value="">Subject…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </>
        ) : (
          <select
            value={classId && subjectId ? `${classId}|${subjectId}` : ""}
            onChange={(e) => {
              const [c = "", s = ""] = e.target.value.split("|");
              choose({ classId: c, subjectId: s });
            }}
            aria-label="Class and subject"
            disabled={!assessmentId}
          >
            <option value="">Class and subject…</option>
            {teachingChoices.map((t) => (
              <option key={t.id} value={`${t.classId}|${t.subjectId}`}>{t.className} · {t.subjectName}</option>
            ))}
          </select>
        )}

        <button type="button" className="portal-button" onClick={openSheet} disabled={!assessmentId || !classId || !subjectId}>
          Open mark sheet
        </button>
      </div>

      {!isAdmin && myTeaching.length === 0 && (
        <p className="portal-muted">You are not assigned to teach any subject yet. Ask an admin to set you up on the Subject Teachers page.</p>
      )}
      {assessmentId && !isAdmin && myTeaching.length > 0 && teachingChoices.length === 0 && (
        <p className="portal-muted">None of your classes sit this assessment.</p>
      )}

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {sheet && (
        <div className="portal-card">
          <h3>{sheet.subjectName} · {sheet.className}</h3>
          <p className="portal-muted">
            {sheet.assessment.name}, marked out of {outOf}. {entered} of {rows.length} entered. Leave a box empty if the
            student has no mark.
          </p>
          {!sheet.canEdit && (
            <p className="portal-notice">These marks have been released, so they can't be changed. Ask an admin if a mark is wrong.</p>
          )}
          {sheet.canEdit && sheet.assessment.released && (
            <p className="portal-notice">These marks are released: students and parents see any change straight away.</p>
          )}

          {sheet.canEdit && rows.length > 0 && (
            <div className="portal-toolbar no-print">
              <button type="button" className="portal-button portal-button--light" onClick={downloadSheet}>
                Download sheet (CSV)
              </button>
              <label className="portal-button portal-button--light mark-upload">
                Upload CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(e) => {
                    uploadCsv(e.target.files?.[0]);
                    e.target.value = ""; // so the same file can be chosen again after fixing it
                  }}
                />
              </label>
              <span className="portal-muted">
                Fill in the Score column in Excel, save as CSV, upload, check the boxes, then Save marks.
              </span>
            </div>
          )}

          {upload && (
            <div className="portal-notice" role="status">
              <p>
                From the file: {upload.filled} score{upload.filled === 1 ? "" : "s"} filled in ({upload.changed} different from
                before)
                {upload.blank > 0 && `, ${upload.blank} blank left as they were`}
                {upload.missing > 0 && `, ${upload.missing} student${upload.missing === 1 ? "" : "s"} not in the file left as they were`}.
                {" "}Nothing is saved until you press Save marks.
              </p>
              {upload.problems.length > 0 && (
                <ul className="mark-upload__problems">
                  {upload.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {rows.length === 0 ? (
            <p className="portal-muted">No active students in this class take {sheet.subjectName}.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table mark-sheet">
                <thead>
                  <tr>
                    <th>Adm. no.</th>
                    <th>Name</th>
                    <th>Score / {outOf}</th>
                    <th>%</th>
                    <th>Level</th>
                    <th>Comment (optional)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const valid = row.score !== "" && !badScore(row.score);
                    const percent = valid ? (Number(row.score) / outOf) * 100 : null;
                    return (
                      <tr key={row.id} className={badScore(row.score) ? "is-error" : undefined}>
                        <td>{row.admissionNo}</td>
                        <td>{row.name}</td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max={outOf}
                            step="0.5"
                            value={row.score}
                            onChange={(e) => updateRow(i, "score", e.target.value)}
                            disabled={!sheet.canEdit}
                            aria-label={`Score for ${row.name}`}
                          />
                        </td>
                        <td>{percent === null ? "" : Math.round(percent)}</td>
                        <td>{percent === null ? "" : bandFor(percent, sheet.bands).code}</td>
                        <td>
                          <input
                            value={row.comment}
                            onChange={(e) => updateRow(i, "comment", e.target.value)}
                            disabled={!sheet.canEdit}
                            maxLength={300}
                            aria-label={`Comment for ${row.name}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {sheet.canEdit && rows.length > 0 && (
            <div className="portal-form__actions">
              <button type="button" className="portal-button" onClick={save} disabled={saving || !unsaved}>
                {saving ? "Saving…" : "Save marks"}
              </button>
              {unsaved && <span className="portal-muted">Unsaved changes</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EnterMarks;
