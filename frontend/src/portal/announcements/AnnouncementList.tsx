// A list of announcements as cards. Used on the Announcements page.
import type { Announcement } from "../../api/types";
import AnnouncementAttachments from "../../components/AnnouncementAttachments/AnnouncementAttachments";
import FormattedText from "../../components/FormattedText/FormattedText";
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
          <FormattedText text={item.body} className="announcement__body" />
          <AnnouncementAttachments attachments={item.attachments} />
        </article>
      ))}
    </div>
  );
};

export default AnnouncementList;
