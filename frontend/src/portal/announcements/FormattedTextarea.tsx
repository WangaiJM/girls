// A text box with a formatting toolbar (bold, italic, heading, lists, link) and a preview.
// The buttons only add simple marks to the text (see utils/formatText.ts), so what is saved
// stays plain text that anyone can read, also in emails.
import { useRef, useState, type KeyboardEvent } from "react";
import FormattedText from "../../components/FormattedText/FormattedText";
import { insertLink, markLines, wrapSelection, type TextChange } from "./announcementOptions";

type ButtonAction = "bold" | "italic" | "heading" | "bullets" | "numbers" | "link";

const BUTTONS: { label: string; title: string; className?: string; action: ButtonAction }[] = [
  { label: "B", title: "Bold (Ctrl+B)", className: "is-bold", action: "bold" },
  { label: "I", title: "Italic (Ctrl+I)", className: "is-italic", action: "italic" },
  { label: "Heading", title: "Heading", action: "heading" },
  { label: "• List", title: "Bullet points", action: "bullets" },
  { label: "1. List", title: "Numbered points", action: "numbers" },
  { label: "Link", title: "Link to a website or email address", action: "link" },
];

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
};

const FormattedTextarea = ({ label, value, onChange, rows = 8, maxLength }: Props) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  // Runs a toolbar change on the current selection, then selects the changed text.
  const apply = (change: (text: string, start: number, end: number) => TextChange | null) => {
    const box = textareaRef.current;
    if (!box) return;
    const result = change(value, box.selectionStart, box.selectionEnd);
    if (!result) return;
    onChange(result.text);
    // Wait for React to put the new text in the box before selecting.
    requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(result.start, result.end);
    });
  };

  const bold = () => apply((t, s, e) => wrapSelection(t, s, e, "**", "bold text"));
  const italic = () => apply((t, s, e) => wrapSelection(t, s, e, "*", "italic text"));
  const link = () =>
    apply((t, s, e) => {
      const address = window.prompt("Link address (a website or an email address):", "https://");
      if (!address || address.trim() === "https://") return null;
      return insertLink(t, s, e, address);
    });

  // Ctrl+B and Ctrl+I, as in a word processor.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "b") {
      event.preventDefault();
      bold();
    } else if (key === "i") {
      event.preventDefault();
      italic();
    }
  };

  const handleButton = (action: ButtonAction) => {
    if (action === "bold") bold();
    else if (action === "italic") italic();
    else if (action === "link") link();
    else apply((t, s, e) => markLines(t, s, e, action));
  };

  return (
    <div className="portal-field formatted-input">
      <span className="formatted-input__label">{label}</span>
      <div className="formatted-input__bar" role="toolbar" aria-label="Formatting">
        {BUTTONS.map((button) => (
          <button
            key={button.title}
            type="button"
            className={button.className}
            title={button.title}
            aria-label={button.title}
            onClick={() => handleButton(button.action)}
            disabled={preview}
          >
            {button.label}
          </button>
        ))}
        <span className="formatted-input__tabs">
          <button type="button" className={preview ? undefined : "is-active"} onClick={() => setPreview(false)}>
            Write
          </button>
          <button type="button" className={preview ? "is-active" : undefined} onClick={() => setPreview(true)}>
            Preview
          </button>
        </span>
      </div>

      {preview ? (
        <div className="formatted-input__preview">
          {value.trim() ? <FormattedText text={value} /> : <p className="portal-muted">Nothing to preview yet.</p>}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={rows}
          maxLength={maxLength}
          required
        />
      )}
      <small className="portal-muted">
        Select text, then press a button. A blank line starts a new paragraph.
      </small>
    </div>
  );
};

export default FormattedTextarea;
