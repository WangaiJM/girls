// Students see their own school record; parents see their daughters' records.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Student } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { formatDate } from "../../utils/date";
import PhotoEditor from "../profile/PhotoEditor";
import { uploadStudentPhoto } from "../profile/profileOptions";
import { fullName, statusNames } from "./studentOptions";

const MyStudents = () => {
  const { user, setUser } = useAuth();
  const isParent = user?.role === "parent";

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ students: Student[] }>("/students/mine")
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the records."))
      .finally(() => setLoading(false));
  }, []);

  // After a photo change: update the record, and for a student her own account (the top bar's photo).
  const setPhoto = (id: string, photo: string | undefined) => {
    setStudents((list) => list.map((s) => (s.id === id ? { ...s, photo } : s)));
    if (user && !isParent) setUser({ ...user, photo });
  };

  return (
    <div>
      <h2>{isParent ? "My Daughters" : "My Details"}</h2>

      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : students.length === 0 ? (
        <p className="portal-muted">
          {isParent
            ? "No student is linked to your account yet. Please contact the school office."
            : "Your school record is not linked to this account yet. Please contact the school office."}
        </p>
      ) : (
        students.map((s) => (
          <div key={s.id} className="portal-card profile-card">
            <PhotoEditor
              photo={s.photo}
              name={fullName(s)}
              canEdit
              onUpload={async (file) => {
                const photo = await uploadStudentPhoto(s.id, file);
                setPhoto(s.id, photo);
              }}
              onRemove={async () => {
                await api(`/profile/students/${s.id}/photo`, { method: "DELETE" });
                setPhoto(s.id, undefined);
              }}
            />
            <div className="profile-card__details">
              <h3>{fullName(s)}</h3>
              <dl className="details-list">
                <dt>Admission no.</dt>
                <dd>{s.admissionNo}</dd>
                <dt>Class</dt>
                <dd>{s.className ?? `Grade ${s.grade}`}</dd>
                <dt>Pathway</dt>
                <dd>{s.pathway || "Not chosen yet"}</dd>
                <dt>Electives</dt>
                <dd>{s.subjects.join(", ") || "None recorded"}</dd>
                {s.dateOfBirth && (
                  <>
                    <dt>Date of birth</dt>
                    <dd>{formatDate(s.dateOfBirth)}</dd>
                  </>
                )}
                <dt>Status</dt>
                <dd>{statusNames[s.status]}</dd>
                {!isParent && s.parents.length > 0 && (
                  <>
                    <dt>Parents</dt>
                    <dd>{s.parents.map((p) => `${p.firstName} ${p.lastName}`).join(", ")}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        ))
      )}
      <p className="portal-muted">If any of these details are wrong, please contact the school office.</p>
    </div>
  );
};

export default MyStudents;
