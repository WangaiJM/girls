// Report-card remarks: the class teacher writes a remark for each of her students for a term,
// and the principal (or an admin) adds the principal's remark. Each student's term mean,
// level and position are shown alongside, from the class marks report.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Assessment, RemarkKind, RemarkSheet, SavedRemark, SchoolClass } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { formatDate } from "../../utils/date";
import { REMARK_MAX, canWritePrincipalRemark } from "./resultOptions";

type Draft = Record<RemarkKind, string>;

const kindNames: Record<RemarkKind, string> = { classTeacher: "Class teacher's remark", principal: "Principal's remark" };

const ReportRemarks = () => {
  const { user } = useAuth();
  const seesAllClasses = canWritePrincipalRemark(user); // admins and the principal

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [classId, setClassId] = useState("");
  const [term, setTerm] = useState("");
  const [sheet, setSheet] = useState<RemarkSheet | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [unsaved, setUnsaved] = useState(false);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the classes."));
    api<{ assessments: Assessment[] }>("/results/assessments")
      .then((data) => setAssessments(data.assessments))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the assessments."));
  }, []);

  // A class teacher sees only her own classes; admins and the principal see every class.
  const classChoices = seesAllClasses ? classes : classes.filter((c) => c.classTeacherId === user?.id);
  const termsFor = (id: string) => {
    const c = classes.find((x) => x.id === id);
    if (!c) return [];
    const list = assessments.filter((a) => a.year === c.year && a.grades.includes(c.grade));
    return [...new Set(list.map((a) => a.term))].sort((a, b) => b - a);
  };
  const terms = termsFor(classId);

  const okToLeave = () => !unsaved || window.confirm("You have unsaved remarks. Leave them without saving?");

  const choose = (nextClass: string, nextTerm: string) => {
    if (!okToLeave()) return;
    setClassId(nextClass);
    setTerm(nextTerm);
    setSheet(null);
    setUnsaved(false);
    setError("");
    setMessage("");
  };

  useEffect(() => {
    if (!classId || !term) return;
    let current = true;
    api<RemarkSheet>(`/results/remarks?${new URLSearchParams({ classId, term }).toString()}`)
      .then((data) => {
        if (!current) return;
        setSheet(data);
        setDrafts(Object.fromEntries(data.students.map((s) => [s.id, { classTeacher: s.classTeacher?.text ?? "", principal: s.principal?.text ?? "" }])));
        setUnsaved(false);
      })
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not load the remarks."));
    return () => {
      current = false;
    };
  }, [classId, term, reload]);

  const type = (studentId: string, kind: RemarkKind, text: string) => {
    setDrafts({ ...drafts, [studentId]: { ...drafts[studentId], [kind]: text } });
    setUnsaved(true);
    setMessage("");
  };

  const editable: RemarkKind[] = sheet
    ? (["classTeacher", "principal"] as RemarkKind[]).filter((k) => (k === "classTeacher" ? sheet.canClassTeacher : sheet.canPrincipal))
    : [];

  // Saves each column the user may write that has changes (an admin may have typed in both).
  const save = async () => {
    if (!sheet) return;
    setSaving(true);
    setError("");
    try {
      const messages: string[] = [];
      for (const kind of editable) {
        const changed = sheet.students.some((s) => (drafts[s.id]?.[kind] ?? "").trim() !== (s[kind]?.text ?? ""));
        if (!changed) continue;
        const data = await api<{ message: string }>("/results/remarks", {
          method: "PUT",
          body: {
            classId,
            term: Number(term),
            kind,
            remarks: sheet.students.map((s) => ({ studentId: s.id, text: drafts[s.id]?.[kind] ?? "" })),
          },
        });
        messages.push(editable.length > 1 ? `${kindNames[kind]}s: ${data.message}` : data.message);
      }
      setMessage(messages.join(" ") || "No changes to save.");
      setUnsaved(false);
      setReload(reload + 1); // shows who wrote each remark and when
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the remarks.");
    } finally {
      setSaving(false);
    }
  };

  const savedBy = (r?: SavedRemark) => r?.by && <small className="remark-by">{r.by}, {formatDate(r.at)}</small>;

  return (
    <div>
      <h2>Report Remarks</h2>
      <p className="portal-muted">
        The class teacher's and the principal's remarks appear on each student's report card. Students and parents see
        them once that term's results are released.
      </p>

      <div className="portal-toolbar">
        <select value={classId} onChange={(e) => choose(e.target.value, String(termsFor(e.target.value)[0] ?? ""))} aria-label="Class">
          <option value="">Choose a class…</option>
          {classChoices.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
        <select value={term} onChange={(e) => choose(classId, e.target.value)} aria-label="Term" disabled={!classId || terms.length === 0}>
          {terms.length === 0 && <option value="">{classId ? "No assessments yet" : "Term…"}</option>}
          {terms.map((t) => (
            <option key={t} value={t}>Term {t}</option>
          ))}
        </select>
      </div>

      {!seesAllClasses && classes.length > 0 && classChoices.length === 0 && (
        <p className="portal-muted">You are not the class teacher of any class. An admin sets class teachers on the Classes page.</p>
      )}
      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {sheet && (
        <div className="portal-card">
          <h3>{sheet.className} · Term {sheet.term}</h3>
          {!sheet.hasResults && <p className="portal-notice">No marks have been entered for this term yet.</p>}

          {sheet.students.length === 0 ? (
            <p className="portal-muted">No students in this class.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table remark-sheet">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Term result</th>
                    <th>{kindNames.classTeacher}</th>
                    <th>{kindNames.principal}</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.name}
                        <small className="remark-by">{s.admissionNo}</small>
                      </td>
                      <td className="remark-sheet__result">
                        {s.mean === null ? "No marks" : (
                          <>
                            <strong>{s.mean}% {s.level}</strong>
                            <small className="remark-by">Position {s.position} of {s.ranked}</small>
                          </>
                        )}
                      </td>
                      {(["classTeacher", "principal"] as RemarkKind[]).map((kind) => (
                        <td key={kind}>
                          {editable.includes(kind) ? (
                            <textarea
                              rows={2}
                              maxLength={REMARK_MAX}
                              value={drafts[s.id]?.[kind] ?? ""}
                              onChange={(e) => type(s.id, kind, e.target.value)}
                              aria-label={`${kindNames[kind]} for ${s.name}`}
                            />
                          ) : (
                            <span>{s[kind]?.text ?? <span className="portal-muted">–</span>}</span>
                          )}
                          {savedBy(s[kind])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {editable.length > 0 && sheet.students.length > 0 && (
            <div className="portal-form__actions">
              <button type="button" className="portal-button" onClick={save} disabled={saving || !unsaved}>
                {saving ? "Saving…" : "Save remarks"}
              </button>
              {unsaved && <span className="portal-muted">Unsaved changes</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReportRemarks;
