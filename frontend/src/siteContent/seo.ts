// Search engine and AI assistant details for the public pages.
// Each public page has two editable fields, `seoTitle` and `seoDescription` (Website Pages →
// a page → "Search engines"). They are used twice:
// - in the browser, by usePageSeo() (the tab title and the tags crawlers read after JavaScript runs);
// - at build time, by scripts/prerender.mjs, which writes each page as its own HTML file with
//   these tags and the page's text already in it (most AI crawlers don't run JavaScript).

// The website's public address, for links in the sitemap, canonical tags and social previews.
export const SITE_URL = "https://petalgirlsschool.ac.ke";

// Made by "npm run images:shrink" into public/ (git-ignored, like the other site pictures).
export const SHARE_IMAGE = "/og-image.jpg"; // 1200 × 630, for link previews on WhatsApp, Facebook, etc.
export const LOGO_IMAGE = "/logo.png"; // square, for Google's school details

// The editor section added to every public page.
export const seoSection = {
  title: "Search engines (Google and AI assistants)",
  fields: [
    {
      key: "seoTitle" as const,
      label: "Search title",
      type: "text" as const,
      help: "Shown as the link in Google and on the browser tab. Best under 60 characters, with the school's name.",
    },
    {
      key: "seoDescription" as const,
      label: "Search description",
      type: "text" as const,
      help: "The line of text under the link in Google, also read by AI assistants. Best 120 to 160 characters.",
    },
  ],
};

export type SeoValues = { seoTitle: string; seoDescription: string };

export type SeoHead = { title: string; description: string; url: string; image: string };

// The tags for one page. `path` is the page's address on the site, e.g. "/admission".
export function seoHead(values: Partial<SeoValues>, path: string, schoolName: string): SeoHead {
  return {
    title: values.seoTitle?.trim() || schoolName,
    description: values.seoDescription?.trim() || "",
    url: SITE_URL + (path === "/" ? "/" : path),
    image: SITE_URL + SHARE_IMAGE,
  };
}
