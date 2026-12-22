// How an editable website page is described. Each page file in ./pages lists its fields
// (what the portal editor shows) and their original text (`defaults`, what the site shows
// until an admin changes it). Only changed fields are saved in the database.

// text: one line · paragraphs: a blank line starts a new paragraph, **words** are bold
// lines: one item per line (a bullet list) · image / file: an uploaded picture or PDF, or a built-in one
// link: a web address · choice: one of `options` (a drop-down)
export type FieldType = "text" | "paragraphs" | "lines" | "image" | "file" | "link" | "choice";

export type TextField<K extends string = string> = {
  key: K;
  label: string;
  type: FieldType;
  help?: string;
  options?: { value: string; label: string }[]; // for "choice"; "" is a valid value
};

// A repeating group, e.g. carousel slides or fee rows. Each item has the same text fields.
export type ListField<K extends string = string> = {
  key: K;
  label: string;
  type: "list";
  itemLabel: string; // e.g. "Slide", shown as "Slide 1", "Slide 2"
  itemFields: TextField[];
  help?: string;
};

export type ContentField<K extends string = string> = TextField<K> | ListField<K>;

export type ListItem = Record<string, string>;
export type PageValues = Record<string, string | ListItem[]>;

export type SitePage<T extends PageValues = PageValues> = {
  id: string; // matches the backend's SITE_PAGES
  title: string;
  path?: string; // the public address, for "View page"
  description: string;
  sections: { title: string; fields: ContentField<Extract<keyof T, string>>[] }[];
  defaults: T;
};
