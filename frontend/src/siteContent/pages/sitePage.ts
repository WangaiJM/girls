// Shared by every public page: the header and the footer.
import type { SitePage } from "../siteContentTypes";

const defaults = {
  schoolName: "Petal Girls Senior School",
  motto: "With God We Triumph",
  footerAddress: "P.O. Box 659 - 20117 Naivasha",
  footerPhone: "0723 819 205",
};

export const sitePage: SitePage<typeof defaults> = {
  id: "site",
  title: "Header & Footer",
  description: "The school name and motto at the top of every page, and the contact details at the bottom.",
  sections: [
    {
      title: "Header",
      fields: [
        { key: "schoolName", label: "School name", type: "text" },
        { key: "motto", label: "Motto", type: "text" },
      ],
    },
    {
      title: "Footer",
      fields: [
        { key: "footerAddress", label: "Postal address", type: "text" },
        { key: "footerPhone", label: "Phone number", type: "text", help: "Visitors on a phone can tap it to call." },
      ],
    },
  ],
  defaults,
};
