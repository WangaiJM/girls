// Small helpers for showing editable website content.
import { API_BASE } from "../api/client";
import type { ListItem, PageValues } from "./siteContentTypes";

// A picture or PDF is either "media:<id>" (uploaded in the portal) or a built-in file's address.
export function mediaUrl(value: string) {
  return value.startsWith("media:") ? `${API_BASE}/media/${value.slice(6)}` : value;
}

// Only ordinary links are allowed, never "javascript:" ones.
export function safeHref(value: string) {
  const href = value.trim();
  return /^(https?:\/\/|mailto:|tel:|\/)/i.test(href) ? href : undefined;
}

// Turns a phone number or email address into a link, so admins only type the number or address.
export function contactHref(value: string) {
  const text = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`;
  if (/^\+?[\d\s()-]{7,20}$/.test(text)) return `tel:${text.replace(/[^\d+]/g, "")}`;
  if (/^https?:\/\//i.test(text)) return text;
  return undefined;
}

export function isEmail(value: string) {
  return contactHref(value)?.startsWith("mailto:") ?? false;
}

// "lines" fields: one item per line, blank lines ignored.
export function splitLines(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// "paragraphs" fields: a blank line starts a new paragraph.
export function splitParagraphs(value: string) {
  return value
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// "School in Numbers" on the Home page: a live count when the figure has one and it has
// loaded (a zero is left out), otherwise the typed number. Figures with nothing to show are
// dropped, as are counted ones while the counts are still loading.
// `counts` is null while loading, "failed" if the backend couldn't be reached.
export function schoolFigures(items: ListItem[], counts: Record<string, number> | null | "failed") {
  const figures: { value: string; label: string }[] = [];
  for (const item of items) {
    const typed = (item.value ?? "").trim();
    const source = item.source ?? "";
    let value = typed;
    if (source) {
      if (counts === null) continue;
      const count = counts === "failed" ? undefined : counts[source];
      if (typeof count === "number") value = count > 0 ? count.toLocaleString("en-GB") : "";
    }
    if (value) figures.push({ value, label: item.label ?? "" });
  }
  return figures;
}

// Fills in the original text for any field the admin hasn't changed. A saved value of the
// wrong kind (e.g. text where a list belongs, after a page's fields changed) is ignored.
export function mergeContent<T extends PageValues>(defaults: T, saved: Record<string, unknown>): T {
  const merged: PageValues = { ...defaults };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = saved[key];
    if (typeof fallback === "string" && typeof value === "string") merged[key] = value;
    if (Array.isArray(fallback) && Array.isArray(value)) {
      merged[key] = value.filter((item): item is ListItem => typeof item === "object" && item !== null);
    }
  }
  return merged as T;
}

// The fields that differ from the original text: the only ones saved.
export function changedFields(defaults: PageValues, values: PageValues) {
  const changed: PageValues = {};
  for (const [key, value] of Object.entries(values)) {
    if (JSON.stringify(value) !== JSON.stringify(defaults[key])) changed[key] = value;
  }
  return changed;
}
