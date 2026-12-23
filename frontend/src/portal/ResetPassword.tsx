// Opened from an emailed link (/reset-password?token=…): forgot password, or a new account's
// welcome email. Saves the new password with POST /api/auth/reset-password; the link then stops working.
import "./portal.scss";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";

const ResetPassword = () => {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords are different. Type the same password in both boxes.");
      return;
    }
    setSaving(true);
    try {
      const data = await api<{ message: string }>("/auth/reset-password", { method: "POST", body: { token, newPassword: password } });
      setDone(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container login-page">
      <form className="portal-card login-card" onSubmit={handleSubmit}>
        <h2>Choose your password</h2>
        {done ? (
          <>
            <p className="portal-success" role="status">{done}</p>
            <Link className="portal-button" to="/login">Log in</Link>
          </>
        ) : !token ? (
          <p className="portal-error" role="alert">
            This link is incomplete. Open it again from the email, or ask for a new one on the{" "}
            <Link to="/forgot-password">Forgot your password?</Link> page.
          </p>
        ) : (
          <>
            <p className="portal-muted">At least 8 characters. Don't use a password you use elsewhere.</p>
            <label className="portal-field">
              New password
              <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
            </label>
            <label className="portal-field">
              Type it again
              <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
            </label>
            {error && <p className="portal-error" role="alert">{error}</p>}
            <button className="portal-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save password"}
            </button>
          </>
        )}
      </form>
    </div>
  );
};

export default ResetPassword;
