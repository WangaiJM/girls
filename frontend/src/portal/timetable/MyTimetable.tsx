// "My Timetable": a teacher's own lessons, a student's class timetable, or each daughter's for a parent.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Period, TimetableEntry } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import TimetableGrid from "./TimetableGrid";
import { lessonsAt } from "./timetableOptions";

type MyTimetables = {
  periods: Period[];
  timetables: { title: string; showClass: boolean; entries: TimetableEntry[] }[];
};

const MyTimetable = () => {
  const { user } = useAuth();
  const [data, setData] = useState<MyTimetables | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<MyTimetables>("/timetable/mine")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the timetable."));
  }, []);

  const isStaff = user?.role === "admin" || user?.role === "staff";

  return (
    <div>
      <h2>{user?.role === "parent" ? "Timetables" : "My Timetable"}</h2>
      {error && <p className="portal-error" role="alert">{error}</p>}
      {!data ? (
        !error && <p className="portal-muted">Loading…</p>
      ) : data.timetables.length === 0 ? (
        <p className="portal-muted">
          {user?.role === "parent" ? "None of your daughters is in a class yet." : "You are not in a class yet."} Please
          contact the school office.
        </p>
      ) : (
        data.timetables.map((t) => (
          <section key={t.title}>
            {!isStaff && <h3 className="portal-heading--section">{t.title}</h3>}
            {isStaff && t.entries.length === 0 && (
              <p className="portal-muted">
                No lessons yet. Lessons appear here once you are set as a subject's teacher and the subject is on the
                class timetable.
              </p>
            )}
            <TimetableGrid
              periods={data.periods}
              renderLesson={(day, period) =>
                lessonsAt(t.entries, day, period).map((lesson) => (
                  <div key={lesson.id}>
                    <strong>{lesson.subjectName}</strong>
                    <br />
                    <small>{t.showClass ? lesson.className : (lesson.teacherName ?? "")}</small>
                  </div>
                ))
              }
            />
          </section>
        ))
      )}
    </div>
  );
};

export default MyTimetable;
