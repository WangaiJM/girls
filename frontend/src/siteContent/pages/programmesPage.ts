import graduationImage from "../../assets/images/site/graduate_4.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  seoTitle: "Programmes (CBC Grades 10-12) | Petal Girls Senior School",
  seoDescription:
    "The Competency-Based Curriculum at Petal Girls Senior School, Naivasha: Grades 10, 11 and 12, STEM, talent development, and life skills and values.",

  bannerImage: graduationImage,
  bannerAlt: "A Petal Girls Senior School graduation celebration",

  eyebrow: "Learn, grow, thrive",
  heading: "Academic Programs",
  introText:
    "Petal Girls Senior School has adopted the Competency-Based Curriculum (CBC) and caters for Senior School (Grades 10, 11, and 12). The first Grade 10 intake is in 2026.",
  notice:
    "A limited number of places will be available at PGSS to students completing their senior school education under the previous curriculum in 2026 and 2027.",
  moreText: [
    "Our CBC approach ensures that every learner is actively engaged, assessed through practical tasks, and empowered with 21st-century skills. We believe in learning by doing, fostering creativity, and instilling confidence in our students.",
    "With well-equipped facilities and a passionate team of educators, we strive to inspire excellence, build confidence, and unlock each student’s potential. Our approach blends contemporary teaching methods with strong values to help students thrive academically and develop into confident, capable leaders.",
  ].join("\n\n"),

  areasHeading: "Our CBC Programs",
  areas: [
    {
      icon: "📖",
      title: "Core Learning Areas",
      subjects: [
        "Literacy and Numeracy",
        "Science and Technology",
        "Social Studies and Life Skills",
        "Creative Arts and Physical Education",
      ].join("\n"),
    },
    { icon: "🔬", title: "STEM Education", subjects: ["Hands-on Science Experiments", "Basic Coding and ICT Skills"].join("\n") },
    {
      icon: "🎨",
      title: "Talent Development",
      subjects: ["Music, Dance, and Drama", "Visual Arts and Crafts", "Sports and Athletics"].join("\n"),
    },
    {
      icon: "🌱",
      title: "Life Skills and Values",
      subjects: ["Leadership and Entrepreneurship", "Environmental Conservation", "Community Service and Citizenship"].join("\n"),
    },
  ],

  approachHeading: "Learning by doing",
  approachText:
    "Through engaging learning experiences, practical assessment, and opportunities to explore their interests, students build the skills and confidence to take on real-world challenges.",
  closing: "Join us in shaping a future-ready generation at Petal Girls Senior School!",
};

export const programmesPage: SitePage<typeof defaults> = {
  id: "programmes",
  title: "Programmes",
  path: "/programmes",
  description: "The curriculum, the notice for students on the previous curriculum, and the programme cards.",
  sections: [
    {
      title: "Banner",
      fields: [
        { key: "bannerImage", label: "Banner picture", type: "image" },
        { key: "bannerAlt", label: "Banner description", type: "text" },
      ],
    },
    {
      title: "Introduction",
      fields: [
        { key: "eyebrow", label: "Small line above the heading", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "introText", label: "Text", type: "paragraphs" },
        { key: "notice", label: "Highlighted notice", type: "paragraphs", help: "Shown in bold, as one paragraph. Leave empty to hide it." },
        { key: "moreText", label: "Text after the notice", type: "paragraphs" },
      ],
    },
    {
      title: "Programmes",
      fields: [
        { key: "areasHeading", label: "Heading", type: "text" },
        {
          key: "areas",
          label: "Programme cards",
          type: "list",
          itemLabel: "Card",
          itemFields: [
            { key: "icon", label: "Icon (an emoji, e.g. 📖)", type: "text" },
            { key: "title", label: "Title", type: "text" },
            { key: "subjects", label: "Subjects", type: "lines" },
          ],
        },
      ],
    },
    {
      title: "Closing",
      fields: [
        { key: "approachHeading", label: "Heading", type: "text" },
        { key: "approachText", label: "Text", type: "paragraphs" },
        { key: "closing", label: "Closing line", type: "text" },
      ],
    },
    seoSection,
  ],
  defaults,
};
