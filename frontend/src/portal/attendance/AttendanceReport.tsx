// Attendance totals for a class over a date range, one row per student.
// Click a student to see the days she was absent, late or excused.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { ClassAttendanceReport, SchoolClass } from "../../api/types";
import { currentYear } from "../students/studentOptions";
import StudentAttendance from "./StudentAttendance";
import { startOfYear, todayString } from "./attendanceOptions";

const AttendanceReport = () => {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [classId, setClassId] = useState("");
  const [from, setFrom] = useState(startOfYear());
  const [to, setTo] = useState(todayString());
  const [report, setReport] = useState<ClassAttendanceReport | null>(null);
  const [studentId, setStudentId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => {
        setClasses(data.classes);
        const first = data.classes.find((c) => c.year === currentYear) ?? data.classes[0];
        if (first) setClassId(first.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load classes."));
  }, []);

  useEffect(() => {
    if (!classId || !from || !to) return;
    api<ClassAttendanceReport>(`/attendance/report/class?classId=${classId}&from=${from}&to=${to}`)
      .then((data) => {
        setReport(data);
        setError("");
      })
      .catch((err) => {
        setReport(null);
        setError(err instanceof Error ? err.message : "Could not load the report.");
      });
  }, [classId, from, to]);

  const changeClass = (id: string) => {
    setClassId(id);
    setStudentId("");
  };

  return (
    <div>
      <h2>Attendance Reports</h2>
      <div className="portal-toolbar">
        <select value={classId} onChange={(e) => changeClass(e.target.value)} aria-label="Class">
          {classes.length === 0 && <option value="">No classes yet</option>}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
        <label className="portal-field--inline">
          From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="portal-field--inline">
          To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {report && (
        <>
          <p className="portal-muted">
            {report.className}: register taken on {report.daysTaken} day{report.daysTaken === 1 ? "" : "s"} in this period.
          </p>
          {report.students.length === 0 ? (
            <p className="portal-muted">No students.</p>
          ) : (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Present</th>
                    <th>Late</th>
                    <th>Absent</th>
                    <th>Excused</th>
                    <th>In school</th>
                  </tr>
                </thead>
                <tbody>
                  {report.students.map((s) => (
                    <tr key={s.id} className={studentId === s.id ? "is-selected" : undefined}>
                      <td>
                        <button type="button" className="link-button" onClick={() => setStudentId(studentId === s.id ? "" : s.id)}>
                          {s.name}
                        </button>
                        <br />
                        <small className="portal-muted">{s.admissionNo}</small>
                      </td>
                      <td>{s.present}</td>
                      <td>{s.late}</td>
                      <td>{s.absent}</td>
                      <td>{s.excused}</td>
                      <td>{s.rate === null ? "—" : `${s.rate}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {studentId && <StudentAttendance studentId={studentId} from={from} to={to} />}
    </div>
  );
};

export default AttendanceReport;
