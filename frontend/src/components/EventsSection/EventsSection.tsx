// "Upcoming Events" on the Home page: the next few public events from the school calendar.
// If there are none, or the backend can't be reached, the section is simply not shown.
// Class names start with "home-event" because the portal dashboard has its own ".event-card".
import "./eventsSection.scss";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { SchoolEvent } from "../../api/types";
import { categoryNames, eventWhen } from "../../portal/calendar/calendarOptions";

// The date tile shows the first day: "25" over "Dec".
function startParts(startDate: string) {
  const start = new Date(`${startDate}T12:00:00`);
  return {
    day: start.getDate(),
    month: start.toLocaleDateString("en-KE", { month: "short" }),
    weekday: start.toLocaleDateString("en-KE", { weekday: "short" }),
  };
}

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
        {events.map((e) => {
          const start = startParts(e.startDate);
          return (
            <li key={`${e.id}-${e.startDate}`} className={`home-event home-event--${e.category}`}>
              <div className="home-event__date" aria-hidden="true">
                <span>{start.month}</span>
                <strong>{start.day}</strong>
                <span>{start.weekday}</span>
              </div>
              <div className="home-event__text">
                <span className="home-event__tag">{categoryNames[e.category]}</span>
                <h3>{e.title}</h3>
                <p className="home-event__when">{eventWhen(e)}</p>
                {e.location && <p className="home-event__where">{e.location}</p>}
                {e.description && <p className="home-event__body">{e.description}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default EventsSection;
