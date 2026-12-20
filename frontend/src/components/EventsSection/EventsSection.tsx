// "Upcoming Events" on the Home page: the next few public events from the school calendar.
// If there are none, or the backend can't be reached, the section is simply not shown.
import "./eventsSection.scss";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { SchoolEvent } from "../../api/types";
import { categoryNames, eventWhen } from "../../portal/calendar/calendarOptions";

const EventsSection = () => {
  const [events, setEvents] = useState<SchoolEvent[]>([]);

  useEffect(() => {
    api<{ events: SchoolEvent[] }>("/events/public")
      .then((data) => setEvents(data.events))
      .catch(() => setEvents([]));
  }, []);

  if (events.length === 0) return null;

  return (
    <section className="events-section" aria-labelledby="events-heading">
      <h2 id="events-heading">Upcoming Events</h2>
      <ul className="events-section__list">
        {events.map((e) => (
          <li key={e.id} className="event-card">
            <p className="event-card__when">{eventWhen(e)}</p>
            <h3>{e.title}</h3>
            <p className="event-card__meta">
              {categoryNames[e.category]}
              {e.location && ` · ${e.location}`}
            </p>
            {e.description && <p className="event-card__body">{e.description}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default EventsSection;
