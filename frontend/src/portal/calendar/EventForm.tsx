// Form for adding a calendar event, or editing one when `event` is passed in.
// For a repeating event, `onlyDate` edits just that one date (it leaves the series);
// otherwise the whole series is edited, starting from its first date.
import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Audience, EventCategory, EventRepeat, SchoolEvent } from "../../api/types";
import { categoryNames, categoryOrder, repeatNames } from "./calendarOptions";

const audienceOptions: { value: Audience; label: string }[] = [
  { value: "public", label: "Public website (Home page)" },
  { value: "staff", label: "Staff" },
  { value: "student", label: "Students" },
  { value: "parent", label: "Parents" },
];

type Props = {
  event?: SchoolEvent;
  startDate?: string; // the day picked on the calendar, for a new event
  onlyDate?: boolean; // a repeating event: change only the date shown (event.startDate)
  onSaved: (message: string) => void;
  onCancel: () => void;
};

const EventForm = ({ event, startDate, onlyDate = false, onSaved, onCancel }: Props) => {
  // Editing a whole series starts from its first date, not the date that was clicked.
  const series = event?.repeat && !onlyDate;
  const firstStart = series ? event.seriesStartDate! : event?.startDate;
  const firstEnd = series ? event.seriesEndDate! : event?.endDate;
  const [values, setValues] = useState({
    title: event?.title ?? "",
    description: event?.description ?? "",
    category: event?.category ?? ("other" as EventCategory),
    startDate: firstStart ?? startDate ?? "",
    endDate: firstEnd && firstEnd !== firstStart ? firstEnd : "",
    startTime: event?.startTime ?? "",
    endTime: event?.endTime ?? "",
    location: event?.location ?? "",
    repeat: (onlyDate ? "none" : (event?.repeat ?? "none")) as EventRepeat,
    repeatUntil: onlyDate ? "" : (event?.repeatUntil ?? ""),
  });
  const [audience, setAudience] = useState<Audience[]>(event?.audience ?? ["staff", "student", "parent"]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleAudience = (value: Audience) => {
    setAudience(audience.includes(value) ? audience.filter((a) => a !== value) : [...audience, value]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (audience.length === 0) {
      setError("Choose at least one audience.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body = { ...values, audience };
      const res = !event
        ? await api<{ message: string }>("/events", { method: "POST", body })
        : onlyDate
          ? await api<{ message: string }>(`/events/${event.id}/dates/${event.startDate}`, { method: "PUT", body })
          : await api<{ message: string }>(`/events/${event.id}`, { method: "PATCH", body });
      onSaved(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the event.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="portal-card portal-form portal-form--wide" onSubmit={handleSubmit}>
      <h3>{!event ? "New event" : onlyDate ? "Edit this date only" : event.repeat ? "Edit the whole series" : "Edit event"}</h3>
      {onlyDate && (
        <p className="portal-muted">Changes here apply only to this date. The other dates of the series stay as they are.</p>
      )}
      {series && <p className="portal-muted">Changes here apply to every date of the series. The dates are counted from the first one.</p>}
      <label className="portal-field">
        Title
        <input
          value={values.title}
          onChange={(e) => setValues({ ...values, title: e.target.value })}
          maxLength={150}
          placeholder="e.g. Term 1 opens, Parents' meeting"
          required
        />
      </label>

      <div className="portal-form__row">
        <label className="portal-field">
          Type
          <select value={values.category} onChange={(e) => setValues({ ...values, category: e.target.value as EventCategory })}>
            {categoryOrder.map((c) => (
              <option key={c} value={c}>{categoryNames[c]}</option>
            ))}
          </select>
        </label>
        <label className="portal-field">
          Place (optional)
          <input value={values.location} onChange={(e) => setValues({ ...values, location: e.target.value })} maxLength={150} />
        </label>
      </div>

      <div className="portal-form__row">
        <label className="portal-field">
          {series ? "First date" : "Date"}
          <input type="date" value={values.startDate} onChange={(e) => setValues({ ...values, startDate: e.target.value })} required />
        </label>
        <label className="portal-field">
          Ends on (for events over several days)
          <input
            type="date"
            value={values.endDate}
            min={values.startDate}
            onChange={(e) => setValues({ ...values, endDate: e.target.value })}
          />
        </label>
      </div>

      {!onlyDate && (
        <div className="portal-form__row">
          <label className="portal-field">
            Repeats
            <select value={values.repeat} onChange={(e) => setValues({ ...values, repeat: e.target.value as EventRepeat })}>
              {(Object.keys(repeatNames) as EventRepeat[]).map((r) => (
                <option key={r} value={r}>{repeatNames[r]}</option>
              ))}
            </select>
          </label>
          {values.repeat !== "none" && (
            <label className="portal-field">
              Repeat until{values.repeat === "yearly" ? " (empty = every year)" : ""}
              <input
                type="date"
                value={values.repeatUntil}
                min={values.startDate}
                onChange={(e) => setValues({ ...values, repeatUntil: e.target.value })}
                required={values.repeat !== "yearly"}
              />
            </label>
          )}
        </div>
      )}

      <div className="portal-form__row">
        <label className="portal-field">
          Starts at (empty = all day)
          <input type="time" value={values.startTime} onChange={(e) => setValues({ ...values, startTime: e.target.value })} />
        </label>
        <label className="portal-field">
          Ends at (optional)
          <input type="time" value={values.endTime} onChange={(e) => setValues({ ...values, endTime: e.target.value })} />
        </label>
      </div>

      <label className="portal-field">
        Details (optional)
        <textarea
          value={values.description}
          onChange={(e) => setValues({ ...values, description: e.target.value })}
          rows={3}
          maxLength={3000}
        />
      </label>

      <fieldset className="portal-checkboxes">
        <legend>Who should see it?</legend>
        {audienceOptions.map((option) => (
          <label key={option.value}>
            <input type="checkbox" checked={audience.includes(option.value)} onChange={() => toggleAudience(option.value)} />
            {option.label}
          </label>
        ))}
      </fieldset>
      <p className="portal-muted">Staff see every event, so they can plan around them.</p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      <div className="portal-form__actions">
        <button className="portal-button" type="submit" disabled={saving}>
          {saving ? "Saving…" : event ? "Save changes" : "Add event"}
        </button>
        <button className="portal-button portal-button--light" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
};

export default EventForm;
