import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth, type User } from "../auth/authContext";

const ChangePassword = () => {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await api<{ user: User }>("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      const wasForced = user?.mustChangePassword;
      setUser(data.user);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      if (wasForced) navigate("/portal", { replace: true });
      else setMessage("Your password has been changed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="portal-card portal-form" onSubmit={handleSubmit}>
      <h2>Change Password</h2>
      {user?.mustChangePassword && (
        <p className="portal-notice">Please choose a new password before using the portal.</p>
      )}

      <label className="portal-field">
        Current password
        <input
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
        />
      </label>
      <label className="portal-field">
        New password (at least 8 characters)
        <input
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
      </label>
      <label className="portal-field">
        Confirm new password
        <input
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
      </label>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      <button className="portal-button" type="submit" disabled={submitting}>
        {submitting ? "Saving…" : "Change password"}
      </button>
    </form>
  );
};

export default ChangePassword;
