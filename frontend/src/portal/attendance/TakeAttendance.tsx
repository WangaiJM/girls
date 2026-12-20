// The daily class register. The class teacher, the class's subject teachers and admins can take it.
// Everyone starts as Present; the teacher marks the exceptions and saves.
// Parents of students marked Absent get an email (once per day).
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { AttendanceStatus, RegisterData } from "../../api/types";
import { statusLabels, statusOrder } from "./attendanceOptions";

type ClassOption = { id: string; name: string; year: number };
type Mark = { status: AttendanceStatus; note: string };

const TakeAttendance = () => {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [today, setToday] = useState("");
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState("");
  const [register, setRegister] = useState<RegisterData | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ classes: ClassOption[]; today: string }>("/attendance/classes")
      .then((data) => {
        setClasses(data.classes);
        setToday(data.today);
        setDate(data.today);
        if (data.classes[0]) setClassId(data.classes[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your classes."))
      .finally(() => setLoadingClasses(false));
  }, []);

  // Load the register whenever the class or date changes.
  useEffect(() => {
    if (!classId || !date) return;
    api<RegisterData>(`/attendance/register?classId=${classId}&date=${date}`)
      .then((data) => {
        setRegister(data);
        const start: Record<string, Mark> = {};
        for (const s of data.students) start[s.id] = { status: s.status ?? "present", note: s.note ?? "" };
        setMarks(start);
      })
      .catch((err) => {
        setRegister(null);
        setError(err instanceof Error ? err.message : "Could not load the register.");
      });
  }, [classId, date]);

  const choose = (next: { classId?: string; date?: string }) => {
    setRegister(null);
    setError("");
    setMessage("");
    if (next.classId !== undefined) setClassId(next.classId);
    if (next.date !== undefined) setDate(next.date);
  };

  const setMark = (studentId: string, changes: Partial<Mark>) => {
    setMarks({ ...marks, [studentId]: { ...marks[studentId], ...changes } });
  };

  const save = async () => {
    if (!register) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const records = register.students.map((s) => ({ studentId: s.id, status: marks[s.id].status, note: marks[s.id].note }));
      const res = await api<{ message: string }>("/attendance/register", { method: "PUT", body: { classId, date, records } });
      setMessage(res.message);
      setRegister(await api<RegisterData>(`/attendance/register?classId=${classId}&date=${date}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the register.");
    } finally {
      setSaving(false);
    }
  };

  const counts = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const m of Object.values(marks)) counts[m.status] += 1;

  if (loadingClasses) return <p className="portal-muted">Loading…</p>;

  return (
    <div>
      <h2>Take Attendance</h2>
      {classes.length === 0 ? (
        <p className="portal-muted">
          {error || "You can take the register for classes where you are the class teacher or teach a subject. None are set for you yet."}
        </p>
      ) : (
        <>
          <div className="portal-toolbar">
            <select value={classId} onChange={(e) => choose({ classId: e.target.value })} aria-label="Class">
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input type="date" value={date} max={today} onChange={(e) => choose({ date: e.target.value })} aria-label="Date" />
          </div>

          {error && <p className="portal-error" role="alert">{error}</p>}
          {message && <p className="portal-success">{message}</p>}

          {register && (
            <>
              <p className={register.taken ? "portal-muted" : "portal-notice"}>
                {register.taken
                  ? `Taken${register.takenBy ? ` by ${register.takenBy}` : ""}${register.takenAt ? ` at ${new Date(register.takenAt).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}` : ""}. You can correct it and save again.`
                  : "Not taken yet for this day. Everyone starts as Present: mark anyone absent, late or excused, then save."}
              </p>

              {register.students.length === 0 ? (
                <p className="portal-muted">There are no active students in this class.</p>
              ) : (
                <>
                  <p>
                    <strong>{register.students.length} students:</strong>{" "}
                    {statusOrder.map((s) => `${counts[s]} ${statusLabels[s].toLowerCase()}`).join(" · ")}
                  </p>
                  <div className="portal-table-wrap">
                    <table className="portal-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Status</th>
                          <th>Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {register.students.map((s) => (
                          <tr key={s.id}>
                            <td>
                              {s.name}
                              <br />
                              <small className="portal-muted">
                                {s.admissionNo}
                                {s.parentNotified && " · parent emailed"}
                              </small>
                            </td>
                            <td>
                              <div className="attendance-choice" role="group" aria-label={`${s.name} status`}>
                                {statusOrder.map((status) => (
                                  <button
                                    key={status}
                                    type="button"
                                    className={`attendance-choice__${status}${marks[s.id]?.status === status ? " is-on" : ""}`}
                                    aria-pressed={marks[s.id]?.status === status}
                                    onClick={() => setMark(s.id, { status })}
                                  >
                                    {statusLabels[status]}
                                  </button>
                                ))}
                              </div>
                            </td>
                            <td>
                              <input
                                value={marks[s.id]?.note ?? ""}
                                onChange={(e) => setMark(s.id, { note: e.target.value })}
                                placeholder="Optional"
                                maxLength={200}
                                aria-label={`Note for ${s.name}`}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="portal-form__actions">
                    <button type="button" className="portal-button" onClick={save} disabled={saving}>
                      {saving ? "Saving…" : "Save register"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default TakeAttendance;
