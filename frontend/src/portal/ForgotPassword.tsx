// "Forgot your password?": asks for the login and has a link emailed (POST /api/auth/forgot-password).
// The server answers the same whether or not the account exists, so this page always says "check your inbox".
import "./portal.scss";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

const ForgotPassword = () => {
  const [login, setLogin] = useState("");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSending(true);
    try {
      const data = await api<{ message: string }>("/auth/forgot-password", { method: "POST", body: { login: login.trim() } });
      setSent(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the link.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="container login-page">
      <form className="portal-card login-card" onSubmit={handleSubmit}>
        <h2>Forgot your password?</h2>
        {sent ? (
          <p className="portal-success" role="status">{sent}</p>
        ) : (
          <>
            <p className="portal-muted">
              Enter your email or admission number. If your account has an email address, we'll send a link to choose a
              new password. The link works for one hour.
            </p>
            <label className="portal-field">
              Email or admission number
              <input type="text" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required />
            </label>
            {error && <p className="portal-error" role="alert">{error}</p>}
            <button className="portal-button" type="submit" disabled={sending}>
              {sending ? "Sending…" : "Email me a link"}
            </button>
          </>
        )}
        <p className="portal-muted login-card__help">
          <Link to="/login">Back to log in</Link>. No email address on your account? Ask the school office to reset your password.
        </p>
      </form>
    </div>
  );
};

export default ForgotPassword;
