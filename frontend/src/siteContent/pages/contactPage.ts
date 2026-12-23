import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

// Only Google Maps embed links are shown in the map frame (see Contacts.tsx).
export const MAP_EMBED_PREFIX = "https://www.google.com/maps/embed?";

const defaults = {
  seoTitle: "Contact Us | Petal Girls Senior School, Naivasha",
  seoDescription:
    "Phone numbers, email, postal address and map for Petal Girls Senior School, P.O. Box 659 - 20117 Naivasha, Kenya, or send the school a message online.",

  mapUrl:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3527.1142323527056!2d36.43433177435821!3d-0.798117335286151!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x182925d70a2afc71%3A0xa189939d7b8b4ed8!2sPETAL%20GIRLS%20HIGH%20SCHOOL!5e1!3m2!1sen!2ske!4v1742299290072!5m2!1sen!2ske",
  eyebrow: "We’re here to help",
  heading: "Contact Us",
  intro: "Send us a message or use the details below to get in touch.",
  formHeading: "Send a Message",
  formNote: "Complete the form and we’ll get back to you as soon as possible.",
  detailsHeading: "Our Contact Details",
  details: [
    { label: "Postal address", value: "P.O. Box 659 - 20117 Naivasha" },
    { label: "School office", value: "+254 768 455 739" },
    { label: "Additional contact", value: "+254 723 819 205" },
    { label: "Principal", value: "principal@petalgirlsschool.ac.ke" },
    { label: "Additional email", value: "pnnkariuki@yahoo.com" },
  ],
};

export const contactPage: SitePage<typeof defaults> = {
  id: "contact",
  title: "Contact Us",
  path: "/contacts",
  description: "The map, headings and contact details. The message form itself is fixed; messages arrive in Website Messages.",
  sections: [
    {
      title: "Map",
      fields: [
        {
          key: "mapUrl",
          label: "Google Maps embed link",
          type: "link",
          help: "In Google Maps: Share → Embed a map → copy only the address inside src=\"…\". It starts with https://www.google.com/maps/embed?",
        },
      ],
    },
    {
      title: "Headings",
      fields: [
        { key: "eyebrow", label: "Small line above the heading", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "text" },
        { key: "formHeading", label: "Form heading", type: "text" },
        { key: "formNote", label: "Text above the form", type: "text" },
      ],
    },
    {
      title: "Contact details",
      fields: [
        { key: "detailsHeading", label: "Heading", type: "text" },
        {
          key: "details",
          label: "Details",
          type: "list",
          itemLabel: "Detail",
          help: "Phone numbers and email addresses become links automatically.",
          itemFields: [
            { key: "label", label: "Label (e.g. School office)", type: "text" },
            { key: "value", label: "Address, phone number or email", type: "text" },
          ],
        },
      ],
    },
    seoSection,
  ],
  defaults,
};
