import studentsImage from "../../assets/images/site/girls_1.jpg";
import groundsImage from "../../assets/images/site/layout.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  seoTitle: "Admission, Fees and Term Dates | Petal Girls Senior School",
  seoDescription:
    "Term dates and fees for day and boarding students, how to pay, bursaries, and the admission forms to download for Petal Girls Senior School, Naivasha.",

  bannerImage: studentsImage,
  bannerAlt: "Students at Petal Girls Senior School",

  eyebrow: "Join our school community",
  heading: "Welcome to Petal Girls Senior School",
  feesHeading: "Term Dates & Fees",
  feesCaption: "2027 term dates and tuition fees (Ksh)",
  feeRows: [
    { label: "Dates", term1: "04 Jan - 09 Apr", term2: "03 May - 30 Jul", term3: "30 Aug - 05 Nov", total: "" },
    { label: "Day", term1: "9,800", term2: "9,400", term3: "7,300", total: "26,500" },
    { label: "Boarding", term1: "19,700", term2: "19,420", term3: "16,480", total: "55,600" },
  ],
  paymentHeading: "How to pay fees",
  paymentRows: [
    { label: "Bank", value: "Cooperative Bank of Kenya, Naivasha Branch" },
    { label: "M-Pesa Paybill", value: "400200" },
    { label: "Account number", value: "01192835350900" },
    { label: "Account name", value: "PETAL GIRLS HIGH SCHOOL" },
  ],
  paymentNote:
    "Pay through M-Pesa (Lipa na M-Pesa → Paybill) or at any Co-op Bank branch. Keep the M-Pesa message or bank slip as proof of payment.",
  feesText: [
    "New students pay a non-refundable application fee of Ksh 1,000 to cover administration costs. Other fees are payable no later than two weeks before the start of each term.",
    "For students whose parents or guardians are facing financial hardship, the school has a limited number of bursaries available. These are offered on a discretionary basis and can cover between 25% and, in exceptional cases, 75% of fees for day and boarding students. PGSS may also offer a personalised payment plan for fees not covered by a bursary.",
  ].join("\n\n"),
  image: groundsImage,
  imageAlt: "Grounds at Petal Girls Senior School",

  downloads: [
    {
      description: "Download Admission Form for the 2027 academic year:",
      label: "Admission Form For 2027",
      file: "/documents/admission/Admission%20form%202027.pdf",
    },
    {
      description: "Download the Bursary Application Form:",
      label: "PGSS Bursary Application Form",
      file: "/documents/admission/PGSS%20Bursary%20Application%20Form.pdf",
    },
    {
      description: "Download PGSS Code of Conduct:",
      label: "PGSS Code of Conduct",
      file: "/documents/admission/PGSS%20Code%20of%20Conduct.pdf",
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
        { key: "paymentHeading", label: "Payment box heading", type: "text", help: "The highlighted box under the table. Empty the rows to hide it." },
        {
          key: "paymentRows",
          label: "Payment details",
          type: "list",
          itemLabel: "Detail",
          itemFields: [
            { key: "label", label: "Name (e.g. Paybill)", type: "text" },
            { key: "value", label: "Value (e.g. 400200)", type: "text" },
          ],
        },
        { key: "paymentNote", label: "Payment box note", type: "paragraphs" },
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
    seoSection,
  ],
  defaults,
};
