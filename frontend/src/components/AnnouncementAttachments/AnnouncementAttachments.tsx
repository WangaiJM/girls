// An announcement's attachments: pictures as thumbnails, PDFs as links. Each opens in a new tab.
// Used in the portal and on the Home page (files on public announcements open without logging in).
import "./announcementAttachments.scss";
import type { AnnouncementAttachment } from "../../api/types";
import { announcementFileUrl, formatSize } from "../../utils/files";

const AnnouncementAttachments = ({ attachments }: { attachments?: AnnouncementAttachment[] }) => {
  if (!attachments || attachments.length === 0) return null;
  const pictures = attachments.filter((a) => a.mimeType.startsWith("image/"));
  const documents = attachments.filter((a) => !a.mimeType.startsWith("image/"));

  return (
    <div className="attachments">
      {pictures.length > 0 && (
        <div className="attachments__pictures">
          {pictures.map((a) => (
            <a key={a.id} href={announcementFileUrl(a.id)} target="_blank" rel="noopener noreferrer" title={a.name}>
              <img src={announcementFileUrl(a.id)} alt={a.name} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {documents.length > 0 && (
        <ul className="attachments__files">
          {documents.map((a) => (
            <li key={a.id}>
              <a href={announcementFileUrl(a.id)} target="_blank" rel="noopener noreferrer">
                <span className="attachments__type">PDF</span>
                {a.name}
              </a>
              <small>{formatSize(a.size)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AnnouncementAttachments;
