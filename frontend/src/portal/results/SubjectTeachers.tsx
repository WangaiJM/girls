// Who teaches each subject in a class. Only the assigned teacher (and admins) can enter
// that class's marks for the subject. Admins set teachers here; staff can view.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { SchoolClass, Subject, TeachingAssignment } from "../../api/types";
import { useAuth } from "../../auth/authContext";

type Teacher = { id: string; name: string; position?: string };

const SubjectTeachers = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classId, setClassId] = useState("");
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load classes."));
    api<{ subjects: Subject[] }>("/subjects")
      .then((data) => setSubjects(data.subjects))
      .catch(() => setSubjects([]));
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    api<{ teachers: Teacher[] }>("/classes/teachers")
      .then((data) => setTeachers(data.teachers))
      .catch(() => setTeachers([]));
  }, [isAdmin]);

  const loadAssignments = async (id: string) => {
    const data = await api<{ assignments: TeachingAssignment[] }>(`/subjects/assignments?classId=${id}`);
    setAssignments(data.assignments);
  };

  const chooseClass = (id: string) => {
    setClassId(id);
    setAssignments([]);
    setMessage("");
    setError("");
    if (id) loadAssignments(id).catch((err) => setError(err instanceof Error ? err.message : "Could not load teachers."));
  };

  const setTeacher = async (subjectId: string, teacherId: string) => {
    setMessage("");
    setError("");
    try {
      const data = await api<{ message: string }>("/subjects/assignments", {
        method: "PUT",
        body: { classId, subjectId, teacherId },
      });
      setMessage(data.message);
      await loadAssignments(classId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  };

  const teacherOf = (subjectId: string) => assignments.find((a) => a.subjectId === subjectId);

  return (
    <div>
      <h2>Subject Teachers</h2>
      <p className="portal-muted">
        Pick a class to see who teaches each subject. Only that teacher (and admins) can enter the class's marks for it.
      </p>

      <div className="portal-toolbar">
        <select value={classId} onChange={(e) => chooseClass(e.target.value)} aria-label="Class">
          <option value="">Choose a class…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {classes.length === 0 && <p className="portal-muted">Add classes on the Classes page first.</p>}
      {classId && subjects.length === 0 && <p className="portal-muted">Add subjects on the Subjects page first.</p>}

      {classId && subjects.length > 0 && (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Teacher</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => {
                const current = teacherOf(s.id);
                return (
                  <tr key={s.id}>
                    <td>
                      {s.name} {s.isCore && <small className="portal-muted">(core)</small>}
                    </td>
                    <td>
                      {isAdmin ? (
                        <select
                          value={current?.teacherId ?? ""}
                          onChange={(e) => setTeacher(s.id, e.target.value)}
                          aria-label={`Teacher for ${s.name}`}
                        >
                          <option value="">No teacher yet</option>
                          {teachers.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}{t.position ? ` · ${t.position}` : ""}</option>
                          ))}
                        </select>
                      ) : (
                        current?.teacherName ?? <span className="portal-muted">Not set</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default SubjectTeachers;
