import { Schema, model } from "mongoose";

// The public website pages admins can edit from the portal. "site" holds things shared by
// every page (header and footer). The Gallery is not here yet; it stays in the code for now.
export const SITE_PAGES = ["site", "home", "about", "admission", "programmes", "facilities", "donation", "contact", "gallery"] as const;

// The text and pictures an admin has changed on one page, e.g. { welcomeHeading: "...", slides: [...] }.
// Only changed fields are stored: the website fills in the rest from the original text in its code,
// so "restore original" is simply saving an empty object.
// `previous` is the content before the last save, so one save can be undone.
const pageContentSchema = new Schema(
  {
    page: { type: String, enum: SITE_PAGES, required: true, unique: true },
    content: { type: Schema.Types.Mixed, default: {} },
    previous: { type: Schema.Types.Mixed },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false },
);

export const PageContent = model("PageContent", pageContentSchema, "page_contents");

// For each uploaded file id, the pages that use it now or in their kept previous version
// (needed if that save is undone). A plain text search is enough: pages store files as "media:<id>".
export async function mediaUsage() {
  const pages = (await PageContent.find().lean()) as unknown as { page: string; content?: unknown; previous?: unknown }[];
  const usage = new Map<string, string[]>();
  for (const p of pages) {
    const text = JSON.stringify([p.content ?? {}, p.previous ?? {}]);
    for (const match of text.matchAll(/media:([a-f0-9]{24})/g)) {
      const list = usage.get(match[1]) ?? [];
      if (!list.includes(p.page)) list.push(p.page);
      usage.set(match[1], list);
    }
  }
  return usage;
}
