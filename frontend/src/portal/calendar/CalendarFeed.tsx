// "Add to my calendar": a private link to this user's school calendar (iCal), for Google Calendar,
// an iPhone or Outlook. The calendar app reads the link itself every few hours, so new and changed
// events reach it without doing anything. The link shows the events this user sees in the portal.
import { useEffect, useState } from "react";
import { api } from "../../api/client";

type Props = { onClose: () => void };

const CalendarFeed = ({ onClose }: Props) => {
  const [url, setUrl] = useState<string | null | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ url: string | null }>("/events/feed")
      .then((data) => setUrl(data.url))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your calendar link."));
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const makeLink = () => {
    if (url && !window.confirm("Make a new link? The current link will stop working in every calendar that uses it.")) return;
    run(async () => {
      const res = await api<{ url: string; message: string }>("/events/feed", { method: "POST" });
      setUrl(res.url);
      setMessage(res.message);
    });
  };

  const turnOff = () => {
    if (!window.confirm("Turn the link off? Calendars using it will stop updating.")) return;
    run(async () => {
      const res = await api<{ message: string }>("/events/feed", { method: "DELETE" });
      setUrl(null);
      setMessage(res.message);
    });
  };

  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(url!);
      setMessage("Link copied.");
    });

  return (
    <div className="portal-card calendar-feed">
      <div className="portal-heading">
        <h3>Add the school calendar to your phone or Google Calendar</h3>
        <button type="button" className="link-button" onClick={onClose}>Close</button>
      </div>
      <p className="portal-muted">
        Your own private link: your calendar app shows the school events you see here, including repeating ones, and
        picks up new and changed events by itself (Google Calendar can take up to a day). Keep the link to yourself;
        anyone who has it can see these events.
      </p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {url === undefined && !error && <p className="portal-muted">Loading…</p>}

      {url === null && (
        <button type="button" className="portal-button" disabled={busy} onClick={makeLink}>
          Make my calendar link
        </button>
      )}

      {url && (
        <>
          <div className="calendar-feed__link">
            <input readOnly value={url} aria-label="Your calendar link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="portal-button" disabled={busy} onClick={copy}>Copy link</button>
          </div>
          <ul className="calendar-feed__steps">
            <li>
              <strong>Google Calendar</strong> (on a computer): Other calendars → <strong>+</strong> → From URL → paste the
              link → Add calendar. It then shows on your Android phone too.
            </li>
            <li>
              <strong>iPhone or iPad:</strong> <a href={url.replace(/^https?:/, "webcal:")}>open the link in Calendar</a>, or
              Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar → paste the link.
            </li>
            <li>
              <strong>Outlook:</strong> Add calendar → Subscribe from web → paste the link.
            </li>
          </ul>
          <div className="portal-form__actions">
            <button type="button" className="portal-button portal-button--light" disabled={busy} onClick={makeLink}>
              Make a new link
            </button>
            <button type="button" className="portal-button portal-button--light danger" disabled={busy} onClick={turnOff}>
              Turn off
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default CalendarFeed;
