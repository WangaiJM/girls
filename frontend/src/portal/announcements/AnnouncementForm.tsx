// Form for posting a new announcement, or editing one when `announcement` is passed in.
import { useState, type ChangeEvent, type FormEvent } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { Announcement, AnnouncementAttachment, Audience } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { toDateInput } from "../../utils/date";
import { announcementFileUrl, formatSize } from "../../utils/files";
import { ATTACHMENT_TYPES, MAX_ATTACHMENTS, canAnnounceToEveryone, uploadAttachment } from "./announcementOptions";
import FormattedTextarea from "./FormattedTextarea";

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

// Audiences only the principal and admins may choose.
const schoolWide: Audience[] = ["public", "parent"];

const AnnouncementForm = ({ announcement, onSaved, onCancel }: Props) => {
  const { user } = useAuth();
  const everyone = canAnnounceToEveryone(user);
  const choices = everyone ? audienceOptions : audienceOptions.filter((o) => !schoolWide.includes(o.value));
  // A teacher editing an older announcement to parents or the public: those are taken off.
  const droppedAudience = !everyone && (announcement?.audience ?? []).some((a) => schoolWide.includes(a));

  const [title, setTitle] = useState(announcement?.title ?? "");
  const [body, setBody] = useState(announcement?.body ?? "");
  const [audience, setAudience] = useState<Audience[]>(
    (announcement?.audience ?? []).filter((a) => everyone || !schoolWide.includes(a)),
  );
  const [pinned, setPinned] = useState(announcement?.pinned ?? false);
  const [publishAt, setPublishAt] = useState(toDateInput(announcement?.publishAt));
  const [expiresAt, setExpiresAt] = useState(toDateInput(announcement?.expiresAt));
  const [emailAudience, setEmailAudience] = useState(false);
  const [attachments, setAttachments] = useState<AnnouncementAttachment[]>(announcement?.attachments ?? []);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleAudience = (value: Audience) => {
    if (audience.includes(value)) setAudience(audience.filter((item) => item !== value));
    else setAudience([...audience, value]);
  };

  // Uploads the chosen files one by one. They join the announcement only when it is saved;
  // a removed or abandoned upload is tidied away by the server.
  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = ""; // so the same file can be chosen again
    if (chosen.length === 0) return;
    setError("");
    const room = MAX_ATTACHMENTS - attachments.length;
    if (chosen.length > room) {
      setError(`An announcement can have at most ${MAX_ATTACHMENTS} attachments.`);
      if (room <= 0) return;
    }

    setUploading(true);
    const added: AnnouncementAttachment[] = [];
    for (const file of chosen.slice(0, room)) {
      try {
        added.push(await uploadAttachment(file));
      } catch (err) {
        setError(`${file.name}: ${err instanceof Error ? err.message : "could not upload."}`);
      }
    }
    setAttachments((current) => [...current, ...added]);
    setUploading(false);
  };

  const removeAttachment = (id: string) => setAttachments(attachments.filter((a) => a.id !== id));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setFieldErrors([]);

    if (audience.length === 0) {
      setError("Choose at least one audience.");
      return;
    }

    setSaving(true);
    const data = { title, body, audience, pinned, publishAt, expiresAt, attachments: attachments.map((a) => a.id) };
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

      <FormattedTextarea label="Message" value={body} onChange={setBody} maxLength={5000} />

      <div className="portal-field announcement-files">
        <span>Attachments (optional)</span>
        {attachments.length > 0 && (
          <ul className="announcement-files__list">
            {attachments.map((a) => (
              <li key={a.id}>
                {a.mimeType.startsWith("image/") ? (
                  <img src={announcementFileUrl(a.id)} alt="" />
                ) : (
                  <span className="announcement-files__pdf">PDF</span>
                )}
                <a href={announcementFileUrl(a.id)} target="_blank" rel="noopener noreferrer">
                  {a.name}
                </a>
                <small>{formatSize(a.size)}</small>
                <button type="button" className="link-button" onClick={() => removeAttachment(a.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {attachments.length < MAX_ATTACHMENTS && (
          <label className="portal-button portal-button--light announcement-files__add">
            {uploading ? "Uploading…" : "Add pictures or PDFs"}
            <input type="file" accept={ATTACHMENT_TYPES} multiple onChange={handleFiles} disabled={uploading} hidden />
          </label>
        )}
        <small className="portal-muted">
          Up to {MAX_ATTACHMENTS} files: pictures up to 5 MB, PDFs up to 10 MB. Only the people who can see this
          announcement can open them. Emails name the files and link to the portal.
        </small>
      </div>

      <fieldset className="portal-checkboxes">
        <legend>Who should see it?</legend>
        {choices.map((option) => (
          <label key={option.value}>
            <input
              type="checkbox"
              checked={audience.includes(option.value)}
              onChange={() => toggleAudience(option.value)}
            />
            {option.label}
          </label>
        ))}
        {!everyone && (
          <small className="portal-muted">Announcements to parents and the public are posted by the principal or an admin.</small>
        )}
        {droppedAudience && (
          <p className="portal-notice">
            This announcement was for parents or the public. Only the principal or an admin can post to them, so those
            have been taken off; choose Staff or Students to save it.
          </p>
        )}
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
        <button className="portal-button" type="submit" disabled={saving || uploading}>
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
