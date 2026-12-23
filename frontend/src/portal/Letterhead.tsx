// The school letterhead at the top of a printout (receipts, statements, timetables, report
// cards), with the document's title under it. The image is assets/images/letterhead.jpg,
// replaced by a developer for now; making it editable by admins is on the roadmap.
import letterhead from "../assets/images/letterhead.jpg";

type Props = {
  title: string; // e.g. "Fee Receipt"
  note?: string; // shown on the right, e.g. "printed 23 Dec 2026"
  printOnly?: boolean; // hidden on screen, e.g. above a statement
};

const Letterhead = ({ title, note, printOnly = false }: Props) => (
  <header className={`letterhead${printOnly ? " print-only" : ""}`}>
    <img src={letterhead} alt="Petal Girls Senior School, P.O. Box 659 – 20117, Naivasha, Kenya" />
    <p className="letterhead__title">
      <strong>{title}</strong>
      {note && <span>{note}</span>}
    </p>
  </header>
);

export default Letterhead;
