// "News & Announcements" on the Home page. Shows public announcements from the backend.
// If there are none, or the backend can't be reached, the section is simply not shown.
import "./newsSection.scss";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { Announcement } from "../../api/types";
import { formatDate } from "../../utils/date";
import AnnouncementAttachments from "../AnnouncementAttachments/AnnouncementAttachments";
import FormattedText from "../FormattedText/FormattedText";

const NewsSection = () => {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    api<{ announcements: Announcement[] }>("/announcements/public")
      .then((data) => setAnnouncements(data.announcements))
      .catch(() => setAnnouncements([]));
  }, []);

  if (announcements.length === 0) return null;

  return (
    <section className="news-section" aria-labelledby="news-heading">
      <h2 id="news-heading">News &amp; Announcements</h2>
      <div className="news-section__grid">
        {announcements.map((item) => (
          <article key={item.id} className={`news-card${item.pinned ? " news-card--pinned" : ""}`}>
            <p className="news-card__date">
              {item.pinned && <span className="news-card__badge">Important</span>}
              {formatDate(item.publishAt)}
            </p>
            <h3>{item.title}</h3>
            <FormattedText text={item.body} className="news-card__body" />
            <AnnouncementAttachments attachments={item.attachments} />
          </article>
        ))}
      </div>
    </section>
  );
};

export default NewsSection;
