// A student's report card for one term: each subject's scores, weighted term result,
// CBC level and points. Used on the staff student page and on "My Results".
import { useEffect, useState } from "react";
import { api, downloadApiFile } from "../../api/client";
import type { ReportCardData } from "../../api/types";
import Letterhead from "../Letterhead";
import { profilePhotoUrl } from "../profile/profileOptions";
import { typeNames } from "./resultOptions";

// initialTerm: "2027-1" to open that term (e.g. from a "report card ready" email); otherwise the latest.
type Props = { studentId: string; initialTerm?: string };

const ReportCard = ({ studentId, initialTerm = "" }: Props) => {
  const [data, setData] = useState<ReportCardData | null>(null);
  const [term, setTerm] = useState(initialTerm); // "2027-1"; empty = latest
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    const [year, termNo] = term.split("-");
    const query = term ? `?year=${year}&term=${termNo}` : "";
    api<ReportCardData>(`/results/report/${studentId}${query}`)
      .then((result) => {
        setData(result);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the report."))
      .finally(() => setLoading(false));
  }, [studentId, term]);

  if (loading) return <p className="portal-muted">Loading report…</p>;
  if (error) return <p className="portal-error" role="alert">{error}</p>;
  if (!data) return null;

  const { student, terms, report } = data;
  const unreleased = report?.assessments.filter((a) => !a.released) ?? [];

  const downloadPdf = async () => {
    if (!report) return;
    setDownloading(true);
    setDownloadError("");
    try {
      await downloadApiFile(`/results/report/${studentId}/pdf?year=${report.year}&term=${report.term}`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Could not make the PDF.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="report-card">
      <div className="portal-heading no-print">
        <select
          value={report ? `${report.year}-${report.term}` : ""}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Term"
          disabled={terms.length === 0}
        >
          {terms.length === 0 && <option value="">No results yet</option>}
          {terms.map((t) => (
            <option key={`${t.year}-${t.term}`} value={`${t.year}-${t.term}`}>{t.year} · Term {t.term}</option>
          ))}
        </select>
        {report && (
          <span className="portal-heading__side">
            <button type="button" className="portal-button portal-button--light" onClick={downloadPdf} disabled={downloading}>
              {downloading ? "Making PDF…" : "Download PDF"}
            </button>
            <button type="button" className="portal-button portal-button--light" onClick={() => window.print()}>
              Print
            </button>
          </span>
        )}
      </div>
      {downloadError && <p className="portal-error no-print" role="alert">{downloadError}</p>}

      <div className="portal-card">
        <Letterhead title="Report Card" />
        <div className="report-card__head">
          {student.photo && (
            <img className="report-card__photo" src={profilePhotoUrl(student.photo)} alt={`Passport photo of ${student.name}`} />
          )}
          <dl className="details-list">
            <dt>Student</dt>
            <dd>{student.name} ({student.admissionNo})</dd>
            <dt>Class</dt>
            {/* The class she was in that year (from the server); her grade today only when there's no report. */}
            <dd>{student.className ?? (report ? "Not recorded" : `Grade ${student.grade}`)}</dd>
            {student.pathway && (
              <>
                <dt>Pathway</dt>
                <dd>{student.pathway}</dd>
              </>
            )}
            {report && (
              <>
                <dt>Term</dt>
                <dd>Term {report.term}, {report.year}</dd>
              </>
            )}
          </dl>
        </div>
      </div>

      {!report ? (
        <p className="portal-muted">No results have been published yet.</p>
      ) : (
        <>
          {unreleased.length > 0 && (
            <p className="portal-notice no-print">
              Staff view: {unreleased.map((a) => a.name).join(", ")} {unreleased.length === 1 ? "is" : "are"} not
              released yet, so students and parents can't see {unreleased.length === 1 ? "it" : "them"}.
            </p>
          )}

          <div className="portal-table-wrap">
            <table className="portal-table report-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  {report.assessments.map((a) => (
                    <th key={a.id}>
                      {a.name}
                      <small> {typeNames[a.type]} · /{a.outOf} · {a.weight}%</small>
                    </th>
                  ))}
                  <th>Term %</th>
                  <th>Level</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {report.subjects.map((s) => (
                  <tr key={s.subjectId}>
                    <td>
                      {s.name}
                      {s.comments.length > 0 && <small className="report-comment">{s.comments.join(" · ")}</small>}
                    </td>
                    {report.assessments.map((a) => {
                      const score = s.scores[a.id];
                      return <td key={a.id}>{score ? `${score.score} (${Math.round(score.percent)}%)` : "–"}</td>;
                    })}
                    <td>{s.percent ?? "–"}</td>
                    <td title={s.levelLabel}><strong>{s.level ?? "–"}</strong></td>
                    <td>{s.points ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Overall ({report.overall.subjectsGraded} subjects)</th>
                  {report.assessments.map((a) => <th key={a.id}></th>)}
                  <th>{report.overall.percent ?? "–"}</th>
                  <th title={report.overall.levelLabel}>{report.overall.level ?? "–"}</th>
                  <th>{report.overall.meanPoints ?? "–"} <small>mean</small></th>
                </tr>
              </tfoot>
            </table>
          </div>

          {(report.remarks.classTeacher || report.remarks.principal) && (
            <dl className="report-remarks">
              {report.remarks.classTeacher && (
                <>
                  <dt>Class teacher's remark</dt>
                  <dd>{report.remarks.classTeacher}</dd>
                </>
              )}
              {report.remarks.principal && (
                <>
                  <dt>Principal's remark</dt>
                  <dd>{report.remarks.principal}</dd>
                </>
              )}
            </dl>
          )}

          <p className="portal-muted report-key">
            Term % is the weighted average of the term's assessments; a missed assessment is left out rather than
            counted as zero. Levels:{" "}
            {report.bands.map((b, i) => `${b.code} ${b.min}–${i === 0 ? 100 : report.bands[i - 1].min - 1}%`).join(", ")}.
          </p>

          {/* On paper only: room to sign, date and stamp the report (the PDF has the same). */}
          <div className="print-only">
            <div className="report-sign">
              <div className="report-sign__lines">
                <span>Class teacher's signature</span>
                <span>Date</span>
                <span>Principal's signature</span>
                <span>Date</span>
              </div>
              <div className="report-sign__stamp">School stamp</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ReportCard;
