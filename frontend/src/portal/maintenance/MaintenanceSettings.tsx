// Super admin: close the portal for maintenance, or open it again. While it is closed, everyone
// else sees the maintenance page (shown below as a preview) and can't log in; the public website
// stays open with a small notice. The super admin keeps using the portal to check the work.
import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import MaintenancePage from "./MaintenancePage";
import { MAINTENANCE_EVENT, formatUntil, useMaintenance, type MaintenanceStatus } from "./maintenanceOptions";

type SaveResponse = MaintenanceStatus & { notice: string };

const MaintenanceSettings = () => {
  const { status, setStatus } = useMaintenance();
  const [message, setMessage] = useState<string | null>(null); // null = not edited yet
  const [until, setUntil] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!status) return <p className="portal-muted">Loading…</p>;

  // The form starts from what is saved, until the super admin types.
  const messageValue = message ?? status.message;
  const untilValue = until ?? status.until ?? "";

  const save = async (on: boolean, event?: FormEvent) => {
    event?.preventDefault();
    if (on && !status.on && !window.confirm("Close the portal for everyone except you?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api<SaveResponse>("/maintenance", {
        method: "PUT",
        body: { on, message: messageValue, until: untilValue },
      });
      setStatus(res);
      window.dispatchEvent(new Event(MAINTENANCE_EVENT)); // the portal's reminder bar checks again at once
      setMessage(null);
      setUntil(null);
      setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Maintenance Mode</h2>
        <span className={`portal-status portal-status--${status.on ? "expired" : "live"}`}>
          {status.on ? "Portal closed" : "Portal open"}
        </span>
      </div>
      <p className="portal-muted">
        Close the portal while you work on it (e.g. importing data or checking an update). Everyone except you sees the
        page below and can't log in; you keep using the portal as normal. The public website stays open with a short
        notice, M-Pesa payments are still received, and calendar links keep working.
      </p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {notice && <p className="portal-success">{notice}</p>}

      <form className="portal-card portal-form portal-form--wide" onSubmit={(e) => save(status.on, e)}>
        <h3>{status.on ? "The portal is closed" : "Close the portal"}</h3>
        {status.on && status.changedAt && (
          <p className="portal-muted">
            Closed since {new Date(status.changedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}
            {status.until ? `; expected back ${formatUntil(status.until)}` : ""}.
          </p>
        )}
        <label className="portal-field">
          Message for users
          <textarea value={messageValue} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={500} />
        </label>
        <label className="portal-field">
          Expected back (optional, Kenyan time)
          <input type="datetime-local" value={untilValue} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <div className="portal-form__actions">
          {status.on ? (
            <>
              <button type="button" className="portal-button" disabled={busy} onClick={() => save(false)}>
                Open the portal again
              </button>
              <button type="submit" className="portal-button portal-button--light" disabled={busy}>
                Save message
              </button>
            </>
          ) : (
            <button type="button" className="portal-button danger" disabled={busy} onClick={() => save(true)}>
              Close the portal for maintenance
            </button>
          )}
        </div>
      </form>

      <h3 className="portal-heading--section">What everyone else sees</h3>
      <div className="maintenance-preview" aria-label="Preview of the maintenance page">
        <MaintenancePage status={{ ...status, message: messageValue || status.message, until: untilValue || null }} />
      </div>
    </div>
  );
};

export default MaintenanceSettings;
