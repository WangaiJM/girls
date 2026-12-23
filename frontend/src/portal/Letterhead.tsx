// The school letterhead at the top of a printout (receipts, statements, timetables, report
// cards), with the document's title under it. Admins choose the picture on Website Pages →
// Header & Footer; until they do (or if the server can't be reached) the original
// assets/images/letterhead.jpg is shown.
import { mediaUrl } from "../siteContent/contentHelpers";
import { sitePage } from "../siteContent/pages/sitePage";
import { usePageContent } from "../siteContent/usePageContent";

type Props = {
  title: string; // e.g. "Fee Receipt"
  note?: string; // shown on the right, e.g. "printed 23 Dec 2026"
  printOnly?: boolean; // hidden on screen, e.g. above a statement
};

const Letterhead = ({ title, note, printOnly = false }: Props) => {
  const c = usePageContent(sitePage); // null for a moment while loading: title only, no broken picture
  return (
    <header className={`letterhead${printOnly ? " print-only" : ""}`}>
      {c?.letterhead && <img src={mediaUrl(c.letterhead)} alt={`${c.schoolName} letterhead`} />}
      <p className="letterhead__title">
        <strong>{title}</strong>
        {note && <span>{note}</span>}
      </p>
    </header>
  );
};

export default Letterhead;
