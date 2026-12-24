// The school calendar: a month grid with the month's events listed below.
// Click a day to see just that day. Admins and staff add events; staff change only their own.
// A repeating event shows on each of its dates; each date can be changed or removed on its own,
// or the whole series at once.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { SchoolEvent } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import CalendarFeed from "./CalendarFeed";
import EventForm from "./EventForm";
import {
  categoryNames,
  eventWhen,
  eventsOn,
  formatDay,
  monthGrid,
  monthTitle,
  repeatText,
  todayKey,
  weekdayNames,
} from "./calendarOptions";

const audienceNames: Record<string, string> = { public: "Website", staff: "Staff", student: "Students", parent: "Parents" };

const Calendar = () => {
  const { user } = useAuth();
  const canAdd = user?.role === "admin" || user?.role === "staff";

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0–11
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  // The form is open when adding (editing = null) or editing (editing = the event).
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolEvent | null>(null);
  const [onlyDate, setOnlyDate] = useState(false); // editing one date of a repeating event
  const [feedOpen, setFeedOpen] = useState(false); // "Add to my calendar" (iCal link)

  const days = monthGrid(year, month);
  const from = days[0].key;
  const to = days[days.length - 1].key;

  useEffect(() => {
    api<{ events: SchoolEvent[] }>(`/events?from=${from}&to=${to}`)
      .then((data) => {
        setEvents(data.events);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the calendar."));
  }, [from, to, reloadCount]);

  const moveMonth = (step: number) => {
    const next = new Date(year, month + step, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
    setSelectedDay("");
  };

  const goToToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDay(todayKey());
  };

  const openForm = (event: SchoolEvent | null, justThisDate = false) => {
    setEditing(event);
    setOnlyDate(justThisDate);
    setFormOpen(true);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaved = (text: string) => {
    setFormOpen(false);
    setEditing(null);
    setMessage(text);
    setReloadCount(reloadCount + 1);
  };

  // justThisDate: take one date out of a repeating event; otherwise delete the event (all its dates).
  const deleteEvent = async (event: SchoolEvent, justThisDate = false) => {
    const question = justThisDate
      ? `Remove "${event.title}" on ${formatDay(event.startDate)} only? Its other dates stay.`
      : event.repeat
        ? `Delete "${event.title}" and all its dates?`
        : `Delete "${event.title}"?`;
    if (!window.confirm(question)) return;
    setMessage("");
    try {
      const path = justThisDate ? `/events/${event.id}/dates/${event.startDate}` : `/events/${event.id}`;
      const res = await api<{ message: string }>(path, { method: "DELETE" });
      setMessage(res.message);
      setReloadCount(reloadCount + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the event.");
    }
  };

  const canChange = (event: SchoolEvent) => user?.role === "admin" || (user?.role === "staff" && event.authorId === user.id);

  // The list below the grid: the chosen day, or every event that touches this month.
  const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthEnd = `${year}-${String(month + 1).padStart(2, "0")}-31`;
  const listed = selectedDay
    ? eventsOn(events, selectedDay)
    : events.filter((e) => e.startDate <= monthEnd && e.endDate >= monthStart);
  const today = todayKey();

  return (
    <div>
      <div className="portal-heading">
        <h2>School Calendar</h2>
        <div className="portal-heading__side">
          {!feedOpen && (
            <button type="button" className="portal-button portal-button--light" onClick={() => setFeedOpen(true)}>
              Add to my calendar
            </button>
          )}
          {canAdd && !formOpen && (
            <button type="button" className="portal-button" onClick={() => openForm(null)}>Add event</button>
          )}
        </div>
      </div>

      {feedOpen && <CalendarFeed onClose={() => setFeedOpen(false)} />}

      {formOpen && (
        <EventForm
          key={editing ? `${editing.id}-${editing.startDate}-${onlyDate}` : "new"}
          event={editing ?? undefined}
          onlyDate={onlyDate}
          startDate={selectedDay || undefined}
          onSaved={handleSaved}
          onCancel={() => setFormOpen(false)}
        />
      )}

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      <div className="calendar__nav">
        <button type="button" className="portal-button portal-button--light" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button>
        <h3>{monthTitle(year, month)}</h3>
        <button type="button" className="portal-button portal-button--light" onClick={() => moveMonth(1)} aria-label="Next month">›</button>
        <button type="button" className="portal-button portal-button--light" onClick={goToToday}>Today</button>
      </div>

      <div className="calendar">
        {weekdayNames.map((name) => (
          <div key={name} className="calendar__weekday">{name}</div>
        ))}
        {days.map((d) => {
          const dayEvents = eventsOn(events, d.key);
          const classes = ["calendar__day"];
          if (!d.inMonth) classes.push("calendar__day--other");
          if (d.key === today) classes.push("calendar__day--today");
          if (d.key === selectedDay) classes.push("calendar__day--selected");
          return (
            <button
              key={d.key}
              type="button"
              className={classes.join(" ")}
              onClick={() => setSelectedDay(d.key === selectedDay ? "" : d.key)}
              aria-label={`${formatDay(d.key)}, ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}`}
            >
              <span className="calendar__date">{d.day}</span>
              {dayEvents.slice(0, 3).map((e) => (
                <span key={`${e.id}-${e.startDate}`} className={`calendar__chip calendar__chip--${e.category}`}>{e.title}</span>
              ))}
              {dayEvents.length > 3 && <span className="calendar__more">+{dayEvents.length - 3} more</span>}
              {dayEvents.length > 0 && <span className="calendar__dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div className="portal-heading portal-heading--section">
        <h3>{selectedDay ? formatDay(selectedDay) : `Events in ${monthTitle(year, month)}`}</h3>
        {selectedDay && (
          <button type="button" className="link-button" onClick={() => setSelectedDay("")}>Show the whole month</button>
        )}
      </div>

      {listed.length === 0 ? (
        <p className="portal-muted">No events{selectedDay ? " on this day" : " this month"}.</p>
      ) : (
        <div className="event-list">
          {listed.map((e) => (
            <article key={`${e.id}-${e.startDate}`} className={`event-item event-item--${e.category}`}>
              <p className="event-item__meta">
                <span className="portal-status">{categoryNames[e.category]}</span> {eventWhen(e)}
                {e.location && ` · ${e.location}`}
              </p>
              <h4>{e.title}</h4>
              {e.repeat && <p className="portal-muted event-item__repeat">{repeatText(e)}</p>}
              {e.description && <p className="event-item__body">{e.description}</p>}
              {canAdd && (
                <p className="portal-muted event-item__footer">
                  For: {e.audience.map((a) => audienceNames[a]).join(", ")}
                  {e.authorName && ` · added by ${e.authorName}`}
                  {canChange(e) && !e.repeat && (
                    <>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => openForm(e)}>Edit</button>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => deleteEvent(e)}>Delete</button>
                    </>
                  )}
                  {canChange(e) && e.repeat && (
                    <>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => openForm(e, true)}>Edit this date</button>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => openForm(e)}>Edit series</button>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => deleteEvent(e, true)}>Delete this date</button>
                      {" · "}
                      <button type="button" className="link-button" onClick={() => deleteEvent(e)}>Delete series</button>
                    </>
                  )}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default Calendar;
