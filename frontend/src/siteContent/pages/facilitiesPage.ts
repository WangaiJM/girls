import classroomImage from "../../assets/images/site/class_4.jpg";
import gamesImage from "../../assets/images/site/games_7.jpg";
import labImage from "../../assets/images/site/lab_8.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const intro = "Our students have access to facilities that support learning, creativity, and wellbeing:";

const defaults = {
  seoTitle: "Facilities | Petal Girls Senior School, Naivasha",
  seoDescription:
    "Science laboratories, ICT labs, classrooms with interactive boards, and sports and arts facilities at Petal Girls Senior School in Naivasha, Kenya.",

  bannerImage: classroomImage,
  bannerAlt: "Learning at Petal Girls Senior School",
  eyebrow: "Our school",
  sections: [
    {
      title: "Academic Facilities",
      intro,
      items: [
        "8 dedicated science laboratories",
        "Information and Communication Technology (ICT) labs",
        "Classrooms with interactive Promethean Boards",
      ].join("\n"),
      image: labImage,
      imageAlt: "Science laboratory facilities at Petal Girls Senior School",
    },
    {
      title: "Sports Facilities",
      intro,
      items: ["Shaded outdoor play areas", "Art, Music and Drama room"].join("\n"),
      image: gamesImage,
      imageAlt: "Students taking part in school sports and activities",
    },
  ],
};

export const facilitiesPage: SitePage<typeof defaults> = {
  id: "facilities",
  title: "Facilities",
  path: "/facilities",
  description: "The school's facilities, one section each with a list and a picture.",
  sections: [
    {
      title: "Banner",
      fields: [
        { key: "bannerImage", label: "Banner picture", type: "image" },
        { key: "bannerAlt", label: "Banner description", type: "text" },
      ],
    },
    {
      title: "Facilities",
      fields: [
        { key: "eyebrow", label: "Small line above each heading", type: "text" },
        {
          key: "sections",
          label: "Sections",
          type: "list",
          itemLabel: "Section",
          help: "Pictures switch sides from one section to the next.",
          itemFields: [
            { key: "title", label: "Heading", type: "text" },
            { key: "intro", label: "Text before the list", type: "paragraphs" },
            { key: "items", label: "Facilities", type: "lines" },
            { key: "image", label: "Picture", type: "image" },
            { key: "imageAlt", label: "Picture description", type: "text" },
          ],
        },
      ],
    },
    seoSection,
  ],
  defaults,
};
