// One editable field of a website page: the right input for its type (see siteContentTypes.ts).
import { useState } from "react";
import { mediaUrl, safeHref } from "../../siteContent/contentHelpers";
import type { ContentField, ListItem, TextField } from "../../siteContent/siteContentTypes";
import MediaPicker from "./MediaPicker";

type ValueProps = {
  value: string;
  onChange: (value: string) => void;
};

// A picture or PDF: shows what is chosen now, with a button to choose another.
const MediaInput = ({ field, value, onChange }: ValueProps & { field: TextField }) => {
  const [picking, setPicking] = useState(false);
  const kind = field.type === "image" ? "image" : "file";

  return (
    <div className="media-input">
      {value && kind === "image" && <img className="media-input__preview" src={mediaUrl(value)} alt="" />}
      {value && kind === "file" && (
        <a href={mediaUrl(value)} target="_blank" rel="noreferrer">
          {value.startsWith("media:") ? "Open the uploaded PDF" : decodeURIComponent(value.split("/").pop() ?? value)}
        </a>
      )}
      {!value && <span className="portal-muted">None chosen</span>}
      {picking ? (
        <MediaPicker
          kind={kind}
          onChoose={(chosen) => {
            onChange(chosen);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : (
        <button type="button" className="portal-button portal-button--light" onClick={() => setPicking(true)}>
          {kind === "image" ? "Change picture" : "Change file"}
        </button>
      )}
    </div>
  );
};

// A single text, picture or link field.
const SimpleInput = ({ field, value, onChange }: ValueProps & { field: TextField }) => {
  const hint =
    field.type === "paragraphs"
      ? "Leave a blank line between paragraphs. Put **two stars** around words to make them bold."
      : field.type === "lines"
        ? "One item per line."
        : undefined;

  return (
    <div className="portal-field">
      <span>{field.label}</span>
      {field.help && <small className="portal-muted">{field.help}</small>}
      {hint && <small className="portal-muted">{hint}</small>}
      {field.type === "image" || field.type === "file" ? (
        <MediaInput field={field} value={value} onChange={onChange} />
      ) : field.type === "choice" ? (
        <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={field.label}>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.type === "paragraphs" || field.type === "lines" ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={Math.min(14, Math.max(3, Math.ceil(value.length / 90) + value.split("\n").length))}
          maxLength={20000}
          aria-label={field.label}
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={field.type === "link" ? 2000 : 500}
          placeholder={field.type === "link" ? "https://…" : undefined}
          aria-label={field.label}
        />
      )}
      {field.type === "link" && value.trim() && !safeHref(value) && (
        <small className="portal-error">The website won't show this link: it must start with https://</small>
      )}
    </div>
  );
};

// A repeating group (slides, fee rows…): each item can be edited, moved or removed.
const ListInput = ({
  field,
  items,
  onChange,
}: {
  field: Extract<ContentField, { type: "list" }>;
  items: ListItem[];
  onChange: (items: ListItem[]) => void;
}) => {
  const setItem = (index: number, key: string, value: string) =>
    onChange(items.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  const move = (index: number, by: number) => {
    const next = [...items];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  const remove = (index: number) => {
    if (!window.confirm(`Remove ${field.itemLabel.toLowerCase()} ${index + 1}?`)) return;
    onChange(items.filter((_, i) => i !== index));
  };

  const add = () => onChange([...items, Object.fromEntries(field.itemFields.map((f) => [f.key, ""]))]);

  return (
    <div className="content-list">
      <h4>{field.label}</h4>
      {field.help && <p className="portal-muted">{field.help}</p>}
      {items.map((item, index) => (
        <fieldset key={index} className="content-list__item">
          <legend>
            {field.itemLabel} {index + 1}
          </legend>
          {field.itemFields.map((itemField) => (
            <SimpleInput
              key={itemField.key}
              field={itemField}
              value={item[itemField.key] ?? ""}
              onChange={(value) => setItem(index, itemField.key, value)}
            />
          ))}
          <div className="content-list__actions">
            <button type="button" className="link-button" onClick={() => move(index, -1)} disabled={index === 0}>
              Move up
            </button>
            <button type="button" className="link-button" onClick={() => move(index, 1)} disabled={index === items.length - 1}>
              Move down
            </button>
            <button type="button" className="link-button" onClick={() => remove(index)}>
              Remove
            </button>
          </div>
        </fieldset>
      ))}
      {items.length < 60 && (
        <button type="button" className="portal-button portal-button--light" onClick={add}>
          Add {field.itemLabel.toLowerCase()}
        </button>
      )}
    </div>
  );
};

type ContentFieldInputProps = {
  field: ContentField;
  value: string | ListItem[];
  original: string | ListItem[];
  onChange: (value: string | ListItem[]) => void;
};

const ContentFieldInput = ({ field, value, original, onChange }: ContentFieldInputProps) => {
  const changed = JSON.stringify(value) !== JSON.stringify(original);

  return (
    <div className={`content-field${changed ? " content-field--changed" : ""}`}>
      {field.type === "list" ? (
        <ListInput field={field} items={Array.isArray(value) ? value : []} onChange={onChange} />
      ) : (
        <SimpleInput field={field} value={typeof value === "string" ? value : ""} onChange={onChange} />
      )}
      {changed && (
        <button type="button" className="link-button content-field__reset" onClick={() => onChange(original)}>
          Use the original
        </button>
      )}
    </div>
  );
};

export default ContentFieldInput;
