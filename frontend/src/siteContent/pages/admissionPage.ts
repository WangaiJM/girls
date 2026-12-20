import studentsImage from "../../assets/images/girls_1.jpg";
import groundsImage from "../../assets/images/layout.jpg";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  bannerImage: studentsImage,
  bannerAlt: "Students at Petal Girls Senior School",

  eyebrow: "Join our school community",
  heading: "Welcome to Petal Girls Senior School",
  feesHeading: "Term Dates & Fees",
  feesCaption: "2026 term dates and tuition fees (Ksh)",
  feeRows: [
    { label: "Dates", term1: "05 Jan - 02 Apr", term2: "27 Apr - 31 Jul", term3: "24 Aug - 20 Nov", total: "" },
    { label: "Day", term1: "9,800", term2: "9,400", term3: "7,300", total: "26,500" },
    { label: "Boarding", term1: "19,700", term2: "18,420", term3: "14,480", total: "52,600" },
  ],
  feesText: [
    "New students pay a non-refundable application fee of Ksh 1,000 to cover administration costs. Other fees are payable no later than two weeks before the start of each term.",
    "For students whose parents or guardians are facing financial hardship, the school has a limited number of bursaries available. These are offered on a discretionary basis and can cover between 25% and, in exceptional cases, 75% of fees for day and boarding students. PGSS may also offer a personalised payment plan for fees not covered by a bursary.",
  ].join("\n\n"),
  image: groundsImage,
  imageAlt: "Grounds at Petal Girls Senior School",

  downloads: [
    {
      description: "Download Admission Form for the 2026 academic year:",
      label: "Admission Form For 2026",
      file: "/documents/admission/Petal%202026%20Admission%20Form.pdf",
    },
    {
      description: "Download the Bursary Application Form:",
      label: "PGSS Bursary Application Form",
      file: "/documents/admission/PGSS%20Bursary%20Application%20Form.pdf",
    },
    {
      description: "Download PGSS Code of Conduct:",
      label: "PGSS Code of Conduct",
      file: "/documents/admission/PGS%20Code%20of%20Conduct.pdf",
    },
  ],
};

export const admissionPage: SitePage<typeof defaults> = {
  id: "admission",
  title: "Admission",
  path: "/admission",
  description: "Term dates and fees, and the forms parents can download.",
  sections: [
    {
      title: "Banner",
      fields: [
        { key: "bannerImage", label: "Banner picture", type: "image" },
        { key: "bannerAlt", label: "Banner description", type: "text" },
      ],
    },
    {
      title: "Term dates and fees",
      fields: [
        { key: "eyebrow", label: "Small line above the heading", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "feesHeading", label: "Table heading", type: "text" },
        { key: "feesCaption", label: "Table caption", type: "text", help: "Remember to update the year." },
        {
          key: "feeRows",
          label: "Table rows",
          type: "list",
          itemLabel: "Row",
          help: "Columns: Term 1, Term 2, Term 3 and Total. Leave a box empty to show a dash.",
          itemFields: [
            { key: "label", label: "Row name (e.g. Day, Boarding)", type: "text" },
            { key: "term1", label: "Term 1", type: "text" },
            { key: "term2", label: "Term 2", type: "text" },
            { key: "term3", label: "Term 3", type: "text" },
            { key: "total", label: "Total", type: "text" },
          ],
        },
        { key: "feesText", label: "Text under the table", type: "paragraphs" },
        { key: "image", label: "Picture", type: "image" },
        { key: "imageAlt", label: "Picture description", type: "text" },
      ],
    },
    {
      title: "Downloads",
      fields: [
        {
          key: "downloads",
          label: "Forms",
          type: "list",
          itemLabel: "Form",
          help: "Upload the form as a PDF.",
          itemFields: [
            { key: "description", label: "Text above the button", type: "text" },
            { key: "label", label: "Button text", type: "text" },
            { key: "file", label: "PDF file", type: "file" },
          ],
        },
      ],
    },
  ],
  defaults,
};
