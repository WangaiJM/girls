// A list of announcements as cards. Used on the Announcements page and the Dashboard.
import type { Announcement } from "../../api/types";
import { formatDate } from "../../utils/date";

const AnnouncementList = ({ announcements }: { announcements: Announcement[] }) => {
  if (announcements.length === 0) {
    return <p className="portal-muted">There are no announcements right now.</p>;
  }

  return (
    <div className="announcement-list">
      {announcements.map((item) => (
        <article key={item.id} className={`portal-card announcement${item.pinned ? " announcement--pinned" : ""}`}>
          <p className="announcement__meta">
            {item.pinned && <span className="portal-badge">Important</span>}
            {formatDate(item.publishAt)}
            {item.authorName && <> · {item.authorName}</>}
          </p>
          <h3>{item.title}</h3>
          <p className="announcement__body">{item.body}</p>
        </article>
      ))}
    </div>
  );
};

export default AnnouncementList;
