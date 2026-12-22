// My Profile: everyone can change their own phone number and passport photo.
// Name, email, admission number and role are shown but changed only by admins, because
// they are how people log in and appear on school records.
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth, type User } from "../../auth/authContext";
import { roleOptions } from "../admin/roleOptions";
import PhotoEditor from "./PhotoEditor";
import { uploadMyPhoto } from "./profileOptions";

const MyProfile = () => {
  const { user, setUser } = useAuth();
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (!user) return null;
  const name = `${user.firstName} ${user.lastName}`;
  const role = user.isSuperAdmin ? "Super admin" : (roleOptions.find((r) => r.value === user.role)?.label ?? user.role);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await api<{ user: User }>("/profile", { method: "PATCH", body: { phone } });
      setUser(data.user);
      setPhone(data.user.phone ?? "");
      setMessage("Your phone number was saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2>My Profile</h2>

      <div className="portal-card profile-card">
        <PhotoEditor
          photo={user.photo}
          name={name}
          canEdit
          onUpload={async (file) => {
            setUser(await uploadMyPhoto(file));
            setMessage("Your photo was saved.");
          }}
          onRemove={async () => {
            const data = await api<{ user: User }>("/profile/photo", { method: "DELETE" });
            setUser(data.user);
            setMessage("Your photo was removed.");
          }}
        />

        <div className="profile-card__details">
          <dl className="details-list">
            <dt>Name</dt>
            <dd>{name}</dd>
            <dt>Role</dt>
            <dd>{user.role === "staff" && user.position ? `${role} · ${user.position}` : role}</dd>
            {user.email && (
              <>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </>
            )}
            {user.admissionNo && (
              <>
                <dt>Admission no.</dt>
                <dd>{user.admissionNo}</dd>
              </>
            )}
          </dl>

          <form className="portal-form profile-card__form" onSubmit={save}>
            <label className="portal-field">
              Phone number
              <input
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                placeholder="e.g. 0712 345 678"
              />
            </label>
            <button className="portal-button" type="submit" disabled={saving || phone.trim() === (user.phone ?? "")}>
              {saving ? "Saving…" : "Save phone number"}
            </button>
          </form>
        </div>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      <p className="portal-muted">
        Use a clear, recent photo of your face, looking at the camera. It is cut to passport shape from the middle
        of the picture.
        {user.role === "student" && " Your photo also goes on your school record and report card."} To change your
        name, email or admission number, please contact the school office. Your password is changed under{" "}
        <Link to="/portal/change-password">Change Password</Link>.
      </p>
    </div>
  );
};

export default MyProfile;
