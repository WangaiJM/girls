// A class's weekly timetable. Admins pick the subject for each lesson; staff can view.
// Teachers come from the Subject Teachers page, so they are not picked here.
// Printing: one landscape page with the class name; admins' dropdowns print as plain text.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Period, SchoolClass, Subject, TimetableEntry } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import PrintButton from "../PrintButton";
import { currentYear } from "../students/studentOptions";
import TimetableGrid from "./TimetableGrid";
import { lessonsAt } from "./timetableOptions";

type ClassTimetableData = { className: string; periods: Period[]; entries: TimetableEntry[] };

const ClassTimetable = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classId, setClassId] = useState("");
  const [data, setData] = useState<ClassTimetableData | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");

  // Start on the first class of this year.
  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((res) => {
        setClasses(res.classes);
        const first = res.classes.find((c) => c.year === currentYear) ?? res.classes[0];
        if (first) setClassId(first.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load classes."));
    api<{ subjects: Subject[] }>("/subjects")
      .then((res) => setSubjects(res.subjects))
      .catch(() => setSubjects([]));
  }, []);

  useEffect(() => {
    if (!classId) return;
    api<ClassTimetableData>(`/timetable/class/${classId}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the timetable."));
  }, [classId]);

  const changeClass = (id: string) => {
    setClassId(id);
    setData(null);
    setMessage("");
    setWarning("");
    setError("");
  };

  const setLesson = async (day: number, period: Period, subjectId: string) => {
    setError("");
    setMessage("");
    setWarning("");
    try {
      const res = await api<{ message: string; warning?: string }>(`/timetable/class/${classId}/slot`, {
        method: "PUT",
        body: { day, periodId: period.id, subjectId },
      });
      setMessage(res.message);
      setWarning(res.warning ?? "");
      setData(await api<ClassTimetableData>(`/timetable/class/${classId}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the lesson.");
    }
  };

  const renderLesson = (day: number, period: Period) => {
    const lesson = lessonsAt(data?.entries ?? [], day, period)[0];
    if (isAdmin) {
      return (
        <div className="timetable__edit">
          <select
            value={lesson?.subjectId ?? ""}
            onChange={(e) => setLesson(day, period, e.target.value)}
            aria-label={`Subject, day ${day}, ${period.name}`}
          >
            <option value="">—</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          {lesson && <strong className="print-only">{lesson.subjectName}</strong>}
          {lesson && <small>{lesson.teacherName ?? "No teacher set"}</small>}
        </div>
      );
    }
    if (!lesson) return null;
    return (
      <>
        <strong>{lesson.subjectName}</strong>
        <br />
        <small>{lesson.teacherName ?? "No teacher set"}</small>
      </>
    );
  };

  const chosenClass = classes.find((c) => c.id === classId);

  return (
    <div>
      <div className="portal-heading no-print">
        <h2>Class Timetables</h2>
        {data && <PrintButton />}
      </div>
      <p className="portal-muted no-print">
        Teachers come from <Link to="/portal/subject-teachers">Subject Teachers</Link>; the periods from{" "}
        <Link to="/portal/bell-times">Bell Times</Link>.
      </p>

      <div className="portal-toolbar no-print">
        <select value={classId} onChange={(e) => changeClass(e.target.value)} aria-label="Class">
          {classes.length === 0 && <option value="">No classes yet</option>}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
      </div>

      {error && <p className="portal-error no-print" role="alert">{error}</p>}
      {message && <p className="portal-success no-print">{message}</p>}
      {warning && <p className="portal-notice no-print">{warning}</p>}

      {data && (
        <section className="timetable-sheet">
          <header className="print-head print-only">
            <strong>Petal Girls School</strong>
            <span>Timetable · {chosenClass ? `${chosenClass.name} (${chosenClass.year})` : data.className}</span>
          </header>
          <TimetableGrid periods={data.periods} renderLesson={renderLesson} />
        </section>
      )}
    </div>
  );
};

export default ClassTimetable;
