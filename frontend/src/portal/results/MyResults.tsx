// Students see their own report card; parents pick one of their daughters.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Student } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { fullName } from "../students/studentOptions";
import ReportCard from "./ReportCard";

const MyResults = () => {
  const { user } = useAuth();
  const isParent = user?.role === "parent";

  const [students, setStudents] = useState<Student[]>([]);
  const [chosenId, setChosenId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ students: Student[] }>("/students/mine")
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the records."))
      .finally(() => setLoading(false));
  }, []);

  // The first daughter until the parent picks another.
  const studentId = chosenId || students[0]?.id;

  return (
    <div>
      <h2 className="no-print">{isParent ? "Results" : "My Results"}</h2>
      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : !studentId ? (
        <p className="portal-muted">
          {isParent ? "No student is linked to your account yet." : "Your school record is not linked to this account yet."}{" "}
          Please contact the school office.
        </p>
      ) : (
        <>
          {students.length > 1 && (
            <div className="portal-toolbar no-print">
              <select value={studentId} onChange={(e) => setChosenId(e.target.value)} aria-label="Daughter">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{fullName(s)}</option>
                ))}
              </select>
            </div>
          )}
          {/* key: start fresh (latest term) when switching daughters */}
          <ReportCard key={studentId} studentId={studentId} />
        </>
      )}
    </div>
  );
};

export default MyResults;
