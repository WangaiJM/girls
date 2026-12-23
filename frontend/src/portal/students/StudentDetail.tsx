// One student's record. Staff can view it; admins can also edit it, link parents,
// give her a login account and delete the record.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import type { SchoolClass, Student } from "../../api/types";
import { useAuth, type User } from "../../auth/authContext";
import { formatDate } from "../../utils/date";
import { canManageFees, residenceNames } from "../fees/feeOptions";
import PhotoEditor from "../profile/PhotoEditor";
import { uploadStudentPhoto } from "../profile/profileOptions";
import StudentForm from "./StudentForm";
import { fullName, statusNames } from "./studentOptions";

const emptyParent = { firstName: "", lastName: "", email: "", phone: "", password: "", sendLink: true };

const StudentDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const showFees = canManageFees(user);
  const navigate = useNavigate();
  const location = useLocation();

  const [student, setStudent] = useState<Student | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // A message passed from the previous page (e.g. "Student added") shows first.
  const [message, setMessage] = useState<string>((location.state as { message?: string } | null)?.message ?? "");
  const [editing, setEditing] = useState(false);

  // Linking parents: search existing parent accounts, or create a new one.
  const [parentSearch, setParentSearch] = useState("");
  const [parentResults, setParentResults] = useState<User[] | null>(null);
  const [showNewParent, setShowNewParent] = useState(false);
  const [newParent, setNewParent] = useState(emptyParent);
  // The linked parent being edited (their account's name, email and phone).
  const [editingParent, setEditingParent] = useState<{ id: string; firstName: string; lastName: string; email: string; phone: string } | null>(null);

  const [loginPassword, setLoginPassword] = useState("");

  useEffect(() => {
    api<{ student: Student }>(`/students/${id}`)
      .then((data) => setStudent(data.student))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the student."))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!isAdmin) return;
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch(() => setClasses([]));
  }, [isAdmin]);

  if (loading) return <p className="portal-muted">Loading…</p>;
  if (!student) {
    return (
      <div>
        <p className="portal-error" role="alert">{error || "Student not found."}</p>
        <Link to="/portal/students">Back to students</Link>
      </div>
    );
  }

  // Runs an admin action, shows its message or error, and keeps the updated record.
  const run = async (action: () => Promise<{ student?: Student; message?: string }>, doneMessage = "") => {
    setError("");
    setMessage("");
    try {
      const result = await action();
      if (result.student) setStudent(result.student);
      setMessage(result.message ?? doneMessage);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return false;
    }
  };

  const searchParents = async (event: FormEvent) => {
    event.preventDefault();
    if (!parentSearch.trim()) return;
    try {
      const data = await api<{ users: User[] }>(`/users?role=parent&search=${encodeURIComponent(parentSearch.trim())}`);
      setParentResults(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search parents.");
    }
  };

  const linkParent = (parent: User) =>
    run(
      () => api(`/students/${student.id}/parents`, { method: "POST", body: { parentId: parent.id } }),
      `${parent.firstName} ${parent.lastName} linked as a parent.`,
    ).then((ok) => {
      if (ok) {
        setParentResults(null);
        setParentSearch("");
      }
    });

  const unlinkParent = (parentId: string, name: string) => {
    if (!window.confirm(`Unlink ${name} from ${student.firstName}? Their parent account is kept.`)) return;
    run(() => api(`/students/${student.id}/parents/${parentId}`, { method: "DELETE" }), `${name} unlinked.`);
  };

  // Saves a linked parent's account details (Users API), then reloads the record to show them.
  // Their login email changes too; a changed email also clears a bounce warning.
  const saveParent = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingParent) return;
    const { id: parentId, ...details } = editingParent;
    const ok = await run(async () => {
      await api(`/users/${parentId}`, {
        method: "PATCH",
        body: { firstName: details.firstName, lastName: details.lastName, email: details.email.trim(), phone: details.phone.trim() },
      });
      return api<{ student: Student }>(`/students/${student.id}`);
    }, `Saved ${details.firstName} ${details.lastName}'s details.`);
    if (ok) setEditingParent(null);
  };

  // Creates the parent account on the Users API, then links it to this student.
  const createParent = async (event: FormEvent) => {
    event.preventDefault();
    const { sendLink, password, ...details } = newParent;
    const ok = await run(async () => {
      const created = await api<{ user: User }>("/users", {
        method: "POST",
        body: { ...details, role: "parent", ...(sendLink ? { sendLink: true } : { password }) },
      });
      return api(`/students/${student.id}/parents`, { method: "POST", body: { parentId: created.user.id } });
    }, sendLink
      ? `Parent account created and linked. A link to choose a password was emailed to ${newParent.email}.`
      : `Parent account created and linked. They log in with ${newParent.email} and the temporary password.`);
    if (ok) {
      setShowNewParent(false);
      setNewParent(emptyParent);
    }
  };

  const createLogin = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await run(() =>
      api(`/students/${student.id}/login`, { method: "POST", body: { password: loginPassword } }),
    );
    if (ok) setLoginPassword("");
  };

  const deleteStudent = async () => {
    if (!window.confirm(`Delete the record for ${fullName(student)}? This cannot be undone.`)) return;
    try {
      const data = await api<{ message: string }>(`/students/${student.id}`, { method: "DELETE" });
      navigate("/portal/students", { state: { message: data.message } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the student.");
    }
  };

  return (
    <div>
      <p><Link to="/portal/students">← All students</Link></p>
      <div className="portal-heading">
        <h2>{fullName(student)}</h2>
        {!isAdmin && (
          <div className="portal-heading__side">
            <Link to={`/portal/students/${student.id}/report`} className="portal-button portal-button--light">Report card</Link>
            <Link to={`/portal/students/${student.id}/attendance`} className="portal-button portal-button--light">Attendance</Link>
            {showFees && <Link to={`/portal/fees/students/${student.id}`} className="portal-button portal-button--light">Fees</Link>}
          </div>
        )}
        {isAdmin && !editing && (
          <div className="portal-heading__side">
            <Link to={`/portal/students/${student.id}/report`} className="portal-button portal-button--light">Report card</Link>
            <Link to={`/portal/students/${student.id}/attendance`} className="portal-button portal-button--light">Attendance</Link>
            <Link to={`/portal/fees/students/${student.id}`} className="portal-button portal-button--light">Fees</Link>
            <button type="button" className="portal-button" onClick={() => setEditing(true)}>Edit</button>
            <button type="button" className="portal-button portal-button--light" onClick={deleteStudent}>Delete</button>
          </div>
        )}
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {editing ? (
        <StudentForm
          student={student}
          classes={classes}
          onSaved={(saved, savedMessage) => {
            setStudent(saved);
            setEditing(false);
            setMessage(savedMessage);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="portal-card profile-card">
          <PhotoEditor
            photo={student.photo}
            name={fullName(student)}
            canEdit={isAdmin}
            onUpload={async (file) => {
              const photo = await uploadStudentPhoto(student.id, file);
              setStudent({ ...student, photo });
              setMessage("Photo saved.");
            }}
            onRemove={async () => {
              await api(`/profile/students/${student.id}/photo`, { method: "DELETE" });
              setStudent({ ...student, photo: undefined });
              setMessage("Photo removed.");
            }}
          />
          <dl className="details-list profile-card__details">
            <dt>Admission no.</dt>
            <dd>{student.admissionNo}</dd>
            <dt>Class</dt>
            <dd>{student.className ?? `Grade ${student.grade} (no class yet)`}</dd>
            <dt>Day or boarding</dt>
            <dd>{residenceNames[student.residence]}</dd>
            <dt>Pathway</dt>
            <dd>{student.pathway || "Not chosen yet"}</dd>
            <dt>Electives</dt>
            <dd>{student.subjects.join(", ") || "None recorded"}</dd>
            <dt>Date of birth</dt>
            <dd>{formatDate(student.dateOfBirth) || "Not recorded"}</dd>
            <dt>Year admitted</dt>
            <dd>{student.admissionYear ?? "Not recorded"}</dd>
            <dt>Status</dt>
            <dd>{statusNames[student.status]}</dd>
          </dl>
        </div>
      )}

      <div className="portal-heading portal-heading--section">
        <h3>Parents</h3>
      </div>
      <div className="portal-card">
        {student.parents.length === 0 ? (
          <p className="portal-muted">No parent linked yet.</p>
        ) : (
          <ul className="details-people">
            {student.parents.map((p) => (
              <li key={p.id}>
                <strong>{p.firstName} {p.lastName}</strong> · {p.email} {p.phone && `· ${p.phone}`}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        setEditingParent({ id: p.id, firstName: p.firstName, lastName: p.lastName, email: p.email ?? "", phone: p.phone ?? "" })
                      }
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => unlinkParent(p.id, `${p.firstName} ${p.lastName}`)}
                    >
                      Unlink
                    </button>
                  </>
                )}
                {editingParent?.id === p.id && (
                  <form className="portal-form portal-form--grid parent-edit" onSubmit={saveParent}>
                    <label className="portal-field">
                      First name
                      <input value={editingParent.firstName} onChange={(e) => setEditingParent({ ...editingParent, firstName: e.target.value })} required />
                    </label>
                    <label className="portal-field">
                      Last name
                      <input value={editingParent.lastName} onChange={(e) => setEditingParent({ ...editingParent, lastName: e.target.value })} required />
                    </label>
                    <label className="portal-field">
                      Email (used to log in)
                      <input type="email" value={editingParent.email} onChange={(e) => setEditingParent({ ...editingParent, email: e.target.value })} required />
                    </label>
                    <label className="portal-field">
                      Phone
                      <input value={editingParent.phone} onChange={(e) => setEditingParent({ ...editingParent, phone: e.target.value })} />
                    </label>
                    <p className="portal-muted portal-form__note">
                      This changes their account, so it shows for all their daughters. A new email is also their new login.
                    </p>
                    <div className="portal-form__actions">
                      <button className="portal-button" type="submit">Save</button>
                      <button className="portal-button portal-button--light" type="button" onClick={() => setEditingParent(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {isAdmin && (
          <>
            <form className="portal-toolbar" onSubmit={searchParents}>
              <input
                type="search"
                placeholder="Find a parent account by name or email"
                value={parentSearch}
                onChange={(e) => setParentSearch(e.target.value)}
              />
              <button className="portal-button portal-button--light" type="submit">Find</button>
              {!showNewParent && (
                <button className="portal-button portal-button--light" type="button" onClick={() => setShowNewParent(true)}>
                  New parent account
                </button>
              )}
            </form>

            {parentResults && (
              parentResults.length === 0 ? (
                <p className="portal-muted">No parent accounts match. Create a new one instead.</p>
              ) : (
                <ul className="details-people">
                  {parentResults.map((p) => (
                    <li key={p.id}>
                      {p.firstName} {p.lastName} · {p.email}
                      <button type="button" className="link-button" onClick={() => linkParent(p)}>Link</button>
                    </li>
                  ))}
                </ul>
              )
            )}

            {showNewParent && (
              <form className="portal-form portal-form--grid" onSubmit={createParent}>
                <label className="portal-field">
                  First name
                  <input value={newParent.firstName} onChange={(e) => setNewParent({ ...newParent, firstName: e.target.value })} required />
                </label>
                <label className="portal-field">
                  Last name
                  <input value={newParent.lastName} onChange={(e) => setNewParent({ ...newParent, lastName: e.target.value })} required />
                </label>
                <label className="portal-field">
                  Email (used to log in)
                  <input type="email" value={newParent.email} onChange={(e) => setNewParent({ ...newParent, email: e.target.value })} required />
                </label>
                <label className="portal-field">
                  Phone
                  <input value={newParent.phone} onChange={(e) => setNewParent({ ...newParent, phone: e.target.value })} />
                </label>
                <label className="portal-field portal-field--inline">
                  <input type="checkbox" checked={newParent.sendLink} onChange={(e) => setNewParent({ ...newParent, sendLink: e.target.checked })} />
                  Email them a link to choose their own password
                </label>
                {!newParent.sendLink && (
                  <label className="portal-field">
                    Temporary password
                    <input value={newParent.password} onChange={(e) => setNewParent({ ...newParent, password: e.target.value })} minLength={8} required />
                  </label>
                )}
                <div className="portal-form__actions">
                  <button className="portal-button" type="submit">Create and link</button>
                  <button className="portal-button portal-button--light" type="button" onClick={() => setShowNewParent(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      <div className="portal-heading portal-heading--section">
        <h3>Portal login</h3>
      </div>
      <div className="portal-card">
        {student.login ? (
          <p>
            She logs in with <strong>{student.login.login}</strong>.
            {!student.login.isActive && " Her account is deactivated (see the Users page)."}
          </p>
        ) : isAdmin ? (
          <form className="portal-toolbar" onSubmit={createLogin}>
            <span className="portal-muted">No login yet. She will log in with {student.admissionNo}.</span>
            <input
              placeholder="Temporary password (8+ characters)"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              minLength={8}
              required
            />
            <button className="portal-button" type="submit">Create login</button>
          </form>
        ) : (
          <p className="portal-muted">She does not have a portal login yet.</p>
        )}
      </div>
    </div>
  );
};

export default StudentDetail;
