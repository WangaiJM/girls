import type { SitePage } from "../siteContentTypes";

// Only the Gallery's heading is edited here; the albums and photos are managed in
// Website → Gallery.
const defaults = {
  eyebrow: "Our community in pictures",
  heading: "Life at Petal Girls School",
  intro: "Explore moments from learning, school activities, and our community. Open an album to see its photos.",
};

export const galleryPage: SitePage<typeof defaults> = {
  id: "gallery",
  title: "Gallery",
  path: "/gallery",
  description: "The Gallery's heading. Albums and photos are managed under Website → Gallery.",
  sections: [
    {
      title: "Heading",
      fields: [
        { key: "eyebrow", label: "Small line above the heading", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "paragraphs" },
      ],
    },
  ],
  defaults,
};
