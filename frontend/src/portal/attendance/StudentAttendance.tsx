// One student's attendance: totals, then each day she was absent, late or excused.
// Used on the reports page, the student's record, and My Attendance for students and parents.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { StudentAttendanceReport } from "../../api/types";
import { formatDay, statusLabels } from "./attendanceOptions";

type Props = { studentId: string; from?: string; to?: string; showName?: boolean };

const statusClass = {
  present: "portal-status portal-status--live",
  late: "portal-status portal-status--scheduled",
  excused: "portal-status",
  absent: "portal-status portal-status--failed",
};

const StudentAttendance = ({ studentId, from, to, showName = true }: Props) => {
  const [report, setReport] = useState<StudentAttendanceReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    api<StudentAttendanceReport>(`/attendance/report/student/${studentId}?${params}`)
      .then((data) => {
        setReport(data);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load attendance."));
  }, [studentId, from, to]);

  if (error) return <p className="portal-error" role="alert">{error}</p>;
  if (!report) return <p className="portal-muted">Loading attendance…</p>;

  const { counts } = report;
  const marked = counts.present + counts.absent + counts.late + counts.excused;

  return (
    <section className="portal-card">
      {showName && <h3>{report.student.name} <small className="portal-muted">{report.student.admissionNo}</small></h3>}
      <p className="portal-muted">
        {formatDay(report.from)} to {formatDay(report.to)}
      </p>
      {marked === 0 ? (
        <p className="portal-muted">No attendance recorded in this period.</p>
      ) : (
        <>
          <p>
            <strong>{report.rate}% in school</strong> over {marked} day{marked === 1 ? "" : "s"}: {counts.present} present,{" "}
            {counts.late} late, {counts.absent} absent, {counts.excused} excused.
          </p>
          {report.days.length === 0 ? (
            <p className="portal-muted">Present every day.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {report.days.map((d) => (
                    <tr key={d.date}>
                      <td>{formatDay(d.date)}</td>
                      <td><span className={statusClass[d.status]}>{statusLabels[d.status]}</span></td>
                      <td>{d.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default StudentAttendance;
