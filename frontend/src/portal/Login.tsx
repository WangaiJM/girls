import "./portal.scss";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authContext";
import MaintenancePage from "./maintenance/MaintenancePage";
import { useMaintenance } from "./maintenance/maintenanceOptions";

const Login = () => {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // During maintenance the page explains why; the super admin opens the form below it.
  const { status: maintenance } = useMaintenance();
  const [showForm, setShowForm] = useState(false);

  // Where to go after login: the page they tried to open, or the dashboard.
  const goTo = (location.state as { from?: string } | null)?.from ?? "/portal";

  if (loading) return <p className="portal-loading">Loading…</p>;
  if (user) return <Navigate to={goTo} replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(loginName.trim(), password);
      navigate(goTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (maintenance?.on && !showForm) {
    return (
      <MaintenancePage status={maintenance}>
        <button type="button" className="link-button maintenance-card__admin" onClick={() => setShowForm(true)}>
          Administrator login
        </button>
      </MaintenancePage>
    );
  }

  return (
    <div className="container login-page">
      <form className="portal-card login-card" onSubmit={handleSubmit}>
        <h2>School Portal Login</h2>
        <p className="portal-muted">For staff, students and parents.</p>

        <label className="portal-field">
          Email or admission number
          <input
            type="text"
            autoComplete="username"
            value={loginName}
            onChange={(e) => setLoginName(e.target.value)}
            required
          />
        </label>

        <label className="portal-field">
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <p className="portal-error" role="alert">{error}</p>}

        <button className="portal-button" type="submit" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </button>

        <p className="portal-muted login-card__help">
          <Link to="/forgot-password">Forgot your password?</Link> We'll email you a link to choose a new one.
          Students without an email address: ask the school office.
        </p>
      </form>
    </div>
  );
};

export default Login;
