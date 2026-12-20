// Form for posting a new announcement, or editing one when `announcement` is passed in.
import { useState, type FormEvent } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { Announcement, Audience } from "../../api/types";
import { toDateInput } from "../../utils/date";

const audienceOptions: { value: Audience; label: string }[] = [
  { value: "public", label: "Public website (Home page)" },
  { value: "staff", label: "Staff" },
  { value: "student", label: "Students" },
  { value: "parent", label: "Parents" },
];

type Props = {
  announcement?: Announcement;
  onSaved: (message: string) => void;
  onCancel: () => void;
};

const AnnouncementForm = ({ announcement, onSaved, onCancel }: Props) => {
  const [title, setTitle] = useState(announcement?.title ?? "");
  const [body, setBody] = useState(announcement?.body ?? "");
  const [audience, setAudience] = useState<Audience[]>(announcement?.audience ?? []);
  const [pinned, setPinned] = useState(announcement?.pinned ?? false);
  const [publishAt, setPublishAt] = useState(toDateInput(announcement?.publishAt));
  const [expiresAt, setExpiresAt] = useState(toDateInput(announcement?.expiresAt));
  const [emailAudience, setEmailAudience] = useState(false);

  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleAudience = (value: Audience) => {
    if (audience.includes(value)) setAudience(audience.filter((item) => item !== value));
    else setAudience([...audience, value]);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setFieldErrors([]);

    if (audience.length === 0) {
      setError("Choose at least one audience.");
      return;
    }

    setSaving(true);
    const data = { title, body, audience, pinned, publishAt, expiresAt };
    try {
      const result = announcement
        ? await api<{ message: string }>(`/announcements/${announcement.id}`, { method: "PATCH", body: data })
        : await api<{ message: string }>("/announcements", { method: "POST", body: { ...data, emailAudience } });
      onSaved(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      if (err instanceof ApiRequestError) setFieldErrors(err.details.map((detail) => detail.message));
    } finally {
      setSaving(false);
    }
  };

  const onlyPublic = audience.length > 0 && audience.every((item) => item === "public");

  return (
    <form className="portal-card portal-form portal-form--wide" onSubmit={handleSubmit}>
      <h3>{announcement ? "Edit announcement" : "New announcement"}</h3>

      <label className="portal-field">
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} required />
      </label>

      <label className="portal-field">
        Message
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={5000} required />
      </label>

      <fieldset className="portal-checkboxes">
        <legend>Who should see it?</legend>
        {audienceOptions.map((option) => (
          <label key={option.value}>
            <input
              type="checkbox"
              checked={audience.includes(option.value)}
              onChange={() => toggleAudience(option.value)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      <div className="portal-form__row">
        <label className="portal-field">
          Publish on (empty = now)
          <input type="date" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
        </label>
        <label className="portal-field">
          Hide after (optional)
          <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
      </div>

      <div className="portal-checkboxes">
        <label>
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          Mark as important (shown first)
        </label>
        {!announcement && (
          <label>
            <input
              type="checkbox"
              checked={emailAudience}
              onChange={(e) => setEmailAudience(e.target.checked)}
              disabled={onlyPublic}
            />
            Also email it to staff, students or parents chosen above (those with an email address)
          </label>
        )}
      </div>

      {error && (
        <div className="portal-error" role="alert">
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
          {saving ? "Saving…" : announcement ? "Save changes" : "Post announcement"}
        </button>
        <button className="portal-button portal-button--light" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default AnnouncementForm;
