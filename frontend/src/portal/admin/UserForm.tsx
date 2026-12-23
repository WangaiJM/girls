// Form for adding a new user, or editing an existing one when `user` is passed in.
import { useState, type FormEvent } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { Role, User } from "../../auth/authContext";
import { roleOptions } from "./roleOptions";

type FormValues = {
  firstName: string;
  lastName: string;
  role: Role;
  email: string;
  admissionNo: string;
  phone: string;
  position: string;
  password: string; // only used when adding a new user
  sendLink: boolean; // adding: email them a link to choose their password instead
};

type Props = {
  user?: User; // the user being edited; leave out to add a new user
  isSelf?: boolean; // editing your own account: role cannot be changed
  canMakeAdmin?: boolean; // only the super admin may give the admin role
  onSaved: (user: User, message: string) => void;
  onCancel: () => void;
};

const UserForm = ({ user, isSelf = false, canMakeAdmin = false, onSaved, onCancel }: Props) => {
  const isEditing = Boolean(user);

  const [values, setValues] = useState<FormValues>({
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    role: user?.role ?? "staff",
    email: user?.email ?? "",
    admissionNo: user?.admissionNo ?? "",
    phone: user?.phone ?? "",
    position: user?.position ?? "",
    password: "",
    sendLink: true,
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // A link needs an email address; without one a temporary password is the only way.
  const usingLink = values.sendLink && values.email.trim() !== "";

  const update = (field: keyof FormValues, value: string) => {
    setValues({ ...values, [field]: value });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setFieldErrors([]);
    setSaving(true);

    try {
      if (user) {
        // Editing: send every field. Empty email/admission no./phone/position removes it.
        const data = await api<{ user: User }>(`/users/${user.id}`, {
          method: "PATCH",
          body: {
            firstName: values.firstName,
            lastName: values.lastName,
            role: values.role,
            email: values.email.trim(),
            admissionNo: values.admissionNo.trim(),
            phone: values.phone.trim(),
            position: values.position.trim(),
          },
        });
        onSaved(data.user, `Saved changes to ${data.user.firstName} ${data.user.lastName}.`);
      } else {
        const data = await api<{ user: User }>("/users", {
          method: "POST",
          body: { ...values, sendLink: usingLink, password: usingLink ? undefined : values.password },
        });
        onSaved(
          data.user,
          usingLink
            ? `Account created for ${data.user.firstName} ${data.user.lastName}. A link to choose a password was emailed to ${data.user.email}.`
            : `Account created for ${data.user.firstName} ${data.user.lastName}. Share the temporary password with them.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      if (err instanceof ApiRequestError) {
        setFieldErrors(err.details.map((detail) => detail.message));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="portal-card portal-form portal-form--grid" onSubmit={handleSubmit}>
      <h3>{user ? `Edit ${user.firstName} ${user.lastName}` : "New account"}</h3>

      <label className="portal-field">
        First name
        <input value={values.firstName} onChange={(e) => update("firstName", e.target.value)} required />
      </label>
      <label className="portal-field">
        Last name
        <input value={values.lastName} onChange={(e) => update("lastName", e.target.value)} required />
      </label>
      <label className="portal-field">
        Role
        <select value={values.role} onChange={(e) => update("role", e.target.value)} disabled={isSelf}>
          {roleOptions
            .filter((option) => option.value !== "admin" || canMakeAdmin || values.role === "admin")
            .map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
      </label>
      {values.role === "staff" && (
        <label className="portal-field">
          Position (e.g. Teacher, Bursar)
          <input value={values.position} onChange={(e) => update("position", e.target.value)} />
        </label>
      )}
      {values.role === "student" && (
        <label className="portal-field">
          Admission number
          <input value={values.admissionNo} onChange={(e) => update("admissionNo", e.target.value)} />
        </label>
      )}
      <label className="portal-field">
        Email {values.role === "student" && "(optional)"}
        <input
          type="email"
          value={values.email}
          onChange={(e) => update("email", e.target.value)}
          required={values.role !== "student"}
        />
      </label>
      <label className="portal-field">
        Phone
        <input value={values.phone} onChange={(e) => update("phone", e.target.value)} />
      </label>
      {!isEditing && values.email.trim() !== "" && (
        <label className="portal-field portal-field--inline">
          <input
            type="checkbox"
            checked={values.sendLink}
            onChange={(e) => setValues({ ...values, sendLink: e.target.checked })}
          />
          Email them a link to choose their own password
        </label>
      )}
      {!isEditing && !usingLink && (
        <label className="portal-field">
          Temporary password
          <input
            type="text"
            value={values.password}
            onChange={(e) => update("password", e.target.value)}
            minLength={8}
            required
          />
        </label>
      )}

      {isSelf && <p className="portal-muted portal-form__note">You cannot change your own role.</p>}
      {isEditing && (
        <p className="portal-muted portal-form__note">
          To change this user's password, use “Reset password” in the list.
        </p>
      )}

      {error && (
        <div className="portal-error portal-form__note" role="alert">
          {error}
          {fieldErrors.length > 0 && (
            <ul>
              {fieldErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="portal-form__actions">
        <button className="portal-button" type="submit" disabled={saving}>
          {saving ? "Saving…" : user ? "Save changes" : "Create account"}
        </button>
        <button className="portal-button portal-button--light" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default UserForm;
