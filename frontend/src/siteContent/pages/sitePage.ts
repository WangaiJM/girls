// Shared by every public page: the header and the footer. Also the letterhead at the top of
// the portal's printouts and the PDF report cards (portal/Letterhead.tsx, backend site/letterhead.ts).
import letterheadImage from "../../assets/images/letterhead.jpg";
import logoImage from "../../assets/images/site/logo.jpg";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  logo: logoImage,
  schoolName: "Petal Girls Senior School",
  motto: "With God We Triumph",
  footerAddress: "P.O. Box 659 - 20117 Naivasha",
  footerPhone: "0723 819 205",
  letterhead: letterheadImage,
};

export const sitePage: SitePage<typeof defaults> = {
  id: "site",
  title: "Header & Footer",
  description:
    "The logo, school name and motto at the top of every page, the contact details at the bottom, and the letterhead on printouts.",
  sections: [
    {
      title: "Header",
      fields: [
        {
          key: "logo",
          label: "Logo",
          type: "image",
          help: "Shown at the top of every page, in the portal menu and on the browser tab. A square JPG or PNG works best.",
        },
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
    {
      title: "Letterhead (printouts and PDFs)",
      fields: [
        {
          key: "letterhead",
          label: "Letterhead picture",
          type: "image",
          help: "Shown at the top of receipts, statements, timetables, report cards and PDF report cards. Use a wide JPG or PNG (about 1200 × 340 pixels).",
        },
      ],
    },
  ],
  defaults,
};
