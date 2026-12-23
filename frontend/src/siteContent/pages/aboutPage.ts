import agricultureImage from "../../assets/images/site/agri_10.jpg";
import communityImage from "../../assets/images/site/community_1.jpg";
import assemblyImage from "../../assets/images/site/community_2.jpg";
import graduateImage from "../../assets/images/site/graduate_3.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  seoTitle: "About Us | Petal Girls Senior School, Naivasha",
  seoDescription:
    "The mission, vision and values of Petal Girls Senior School in Naivasha, Kenya, its bursary scheme, and how parents take part in school life.",

  bannerImage: agricultureImage,
  bannerAlt: "Students at Petal Girls Senior School",

  introHeading: "About Us",
  introText: [
    "Petal Girls Senior School (PGSS) has adopted the new Competency-Based Curriculum (CBC) and caters for Senior School students in Grades 10, 11, and 12.",
    "Our CBC approach ensures that every learner is actively engaged, assessed through practical tasks, and empowered with 21st-century skills. We believe in learning by doing, fostering creativity, and instilling confidence in our students.",
    "With well-equipped facilities and a passionate team of educators, we strive to inspire excellence, build confidence, and unlock each student’s full potential. Our approach blends contemporary teaching methods with strong values to help students thrive academically and become confident, capable leaders.",
  ].join("\n\n"),
  introImage: graduateImage,
  introImageAlt: "Petal Girls students celebrating their achievements",

  missionHeading: "Our Mission",
  missionText:
    "To provide a conducive environment for girls in need and to offer high-quality, holistic education that enables students to become responsible and reliable members of their families and communities.",
  visionHeading: "Our Vision",
  visionText: "To become a leading girls school in the provision of high-quality, holistic education for girls in need.",
  objectivesHeading: "Our Objectives",
  objectivesText:
    "To increase girls’ access to, retention in, and completion of high school, enabling them to enrol in colleges and universities. Their self-reliance can stimulate community economic development and help reduce poverty.",
  missionImage: assemblyImage,
  missionImageAlt: "Students gathered at a Petal Girls Senior School assembly",

  bursaryHeading: "Our Bursary Scheme",
  bursaryText: [
    "Through the generosity of its donors, PGSS is able to offer a limited number of bursaries to girls from disadvantaged homes. These are awarded on a discretionary basis and range from 25% to, in exceptional cases, up to 75% of fees for day and boarding students. Applicants are asked to provide details of their personal circumstances and attend an interview at the school.",
    "Instead of, or in addition to, a bursary, PGSS may offer a payment plan to enable payment of any fees not covered by the bursary.",
  ].join("\n\n"),

  parentsHeading: "Parent Involvement at Petal Girls Senior School",
  parentsImage: communityImage,
  parentsImageAlt: "Parents and members of the school community meeting together",
  parentsIntro:
    "At PGSS, we believe a strong partnership between parents and the school community is essential for success. We are proud to cultivate an environment where parents are informed, engaged, and empowered to play a meaningful role in school life.",
  parentTopics: [
    {
      title: "Collaborative Decision-Making",
      text: "Parents are part of the decision-making process. Their input is sought and respected in shaping school policies, programs, and the overall direction of the school. When parents are involved, our students benefit.",
    },
    {
      title: "Academic Clinics",
      text: "At the start of each academic year, we conduct Academic Clinics for every class. These give parents an opportunity to meet teachers, understand the curriculum, and discuss how best to support their daughters throughout the year.",
    },
    {
      title: "Annual General Meeting (AGM)",
      text: "Each year, we hold an Annual General Meeting where key school policies and new initiatives are shared and discussed. This meeting encourages open dialogue and helps align school efforts with the expectations and values of our parent community.",
    },
  ],
  parentsClosing:
    "We thank all our parents for their ongoing support and commitment. Together, we continue to nurture confident, capable, and compassionate young women.",
};

export const aboutPage: SitePage<typeof defaults> = {
  id: "about",
  title: "About Us",
  path: "/about",
  description: "Who the school is, its mission and vision, the bursary scheme and parent involvement.",
  sections: [
    {
      title: "Banner",
      fields: [
        { key: "bannerImage", label: "Banner picture", type: "image" },
        { key: "bannerAlt", label: "Banner description", type: "text" },
      ],
    },
    {
      title: "About us",
      fields: [
        { key: "introHeading", label: "Heading", type: "text" },
        { key: "introText", label: "Text", type: "paragraphs" },
        { key: "introImage", label: "Picture", type: "image" },
        { key: "introImageAlt", label: "Picture description", type: "text" },
      ],
    },
    {
      title: "Mission, vision and objectives",
      fields: [
        { key: "missionHeading", label: "Mission heading", type: "text" },
        { key: "missionText", label: "Mission", type: "paragraphs" },
        { key: "visionHeading", label: "Vision heading", type: "text" },
        { key: "visionText", label: "Vision", type: "paragraphs" },
        { key: "objectivesHeading", label: "Objectives heading", type: "text" },
        { key: "objectivesText", label: "Objectives", type: "paragraphs" },
        { key: "missionImage", label: "Picture", type: "image" },
        { key: "missionImageAlt", label: "Picture description", type: "text" },
      ],
    },
    {
      title: "Bursary scheme",
      fields: [
        { key: "bursaryHeading", label: "Heading", type: "text" },
        { key: "bursaryText", label: "Text", type: "paragraphs" },
      ],
    },
    {
      title: "Parent involvement",
      fields: [
        { key: "parentsHeading", label: "Heading", type: "text" },
        { key: "parentsImage", label: "Picture", type: "image" },
        { key: "parentsImageAlt", label: "Picture description", type: "text" },
        { key: "parentsIntro", label: "Introduction", type: "paragraphs" },
        {
          key: "parentTopics",
          label: "Ways parents take part",
          type: "list",
          itemLabel: "Topic",
          itemFields: [
            { key: "title", label: "Title", type: "text" },
            { key: "text", label: "Text", type: "paragraphs" },
          ],
        },
        { key: "parentsClosing", label: "Closing text", type: "paragraphs" },
      ],
    },
    seoSection,
  ],
  defaults,
};
