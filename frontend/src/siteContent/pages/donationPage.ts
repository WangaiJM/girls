import donationStudentImage from "../../assets/images/site/donate1.jpg";
import donationBannerImage from "../../assets/images/site/donate2.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  seoTitle: "Donate | Petal Girls Senior School, Naivasha",
  seoDescription:
    "Help a girl stay in school: support fees, daily meals, books, uniforms and better classrooms at Petal Girls Senior School, a community school in Naivasha.",

  bannerImage: donationBannerImage,
  bannerAlt: "Support education at Petal Girls Senior School",

  introEyebrow: "Give her a chance",
  introHeading: "Give Her a Chance—Transform a Life Today",
  introText:
    "At PGSS, we see the **dreams in their eyes—young**, determined girls who long for an education but face unimaginable hardships. Many come from families struggling to afford a meal, let alone school fees. Some have lost parents; others are fighting against traditions that do not believe in educating girls. Yet, despite it all, they hold on to hope.",
  introImage: donationStudentImage,
  introImageAlt: "A student whose education is supported by the school community",

  impactEyebrow: "Your support makes a difference",
  impactHeading: "But hope alone is not enough.",
  impactText:
    "These girls need books, uniforms, safe classrooms, and teachers who believe in them. They need meals that keep them from learning on empty stomachs. They need **you.** With your support, we can:",
  ways: [
    {
      icon: "📚",
      title: "Provide education",
      description: "Many girls at our school rely on scholarships because their families cannot afford even the smallest fees.",
    },
    { icon: "🥣", title: "Offer daily meals", description: "For some students, the school lunch is the only meal they will get all day." },
    {
      icon: "🎒",
      title: "Supply books, uniforms, and essentials",
      description: "A single textbook can change the way a girl sees her future.",
    },
    {
      icon: "🏫",
      title: "Improve our learning environment",
      description: "Safe, well-equipped classrooms can mean the difference between dropping out and excelling.",
    },
  ],

  appealHeading: "Donate now. Change a life forever.",
  appealText: [
    "Every donation, no matter the amount, gives a girl a chance to stay in school, dream bigger, and believe in herself.",
    "Today, you can be the reason a girl stays in school, writes her first exam, walks proudly in her uniform, and dares to believe in a future beyond poverty.",
    "For donations or partnerships, please reach out to us by phone or email. Your kindness today will shape a girl’s tomorrow. Thank you for believing in them.",
  ].join("\n\n"),
  contacts: [
    { label: "Call", value: "+254 768 455 739" },
    { label: "Call", value: "+254 723 819 205" },
    { label: "Email", value: "petalghschool@gmail.com" },
  ],

  partnersEyebrow: "Together we make a difference",
  partnersHeading: "Thanks To Our Partners",
  partners: [
    {
      name: "Barry Topple and Family",
      text: [
        "Petal Girls Senior School and Petal Vocational Training Centre extend our sincere gratitude to Barry Topple and his family for their extraordinary generosity. Their substantial donation will help us enhance educational programs and resources for our students.",
        "Their contribution is an investment in our students’ future, providing tools and opportunities to succeed. We are deeply thankful for their support and commitment to making a meaningful difference.",
        "On behalf of our students, faculty, and community, thank you to Barry Topple and his family for their kindness and generosity.",
      ].join("\n\n"),
      linkLabel: "",
      linkUrl: "",
    },
    {
      name: "Barbara Dougan Foundation",
      text: [
        "We extend our deepest gratitude to the Barbara Dougan Foundation for its unwavering support and commitment to empowering girls through education. Its generosity has provided essential resources, scholarships, and a nurturing learning environment for girls who might otherwise be denied an education.",
        "Because of this continued partnership, our learners have hope, opportunity, and a brighter future. Thank you for believing in our mission and standing with us in this journey of change.",
      ].join("\n\n"),
      linkLabel: "Barbara Dougan Foundation – Petal CBO School",
      linkUrl: "https://barbaradouganfoundation.org/petalcboschool",
    },
    {
      name: "Global Development Group",
      text: "We are proud to be supported by Global Development Group (GDG), an organization committed to sustainable development and education empowerment. This partnership helps us provide quality education, boarding facilities, and opportunities for girls to break the cycle of poverty.",
      linkLabel: "Global Development Group Australia – Petal School",
      linkUrl:
        "https://globaldevelopmentgroup.org/Projects/Details?id=174&projectName=Petal%20Girls%20High%20School&projectNum=J991N&FromShortUrl=False&source=pweb",
    },
  ],
};

export const donationPage: SitePage<typeof defaults> = {
  id: "donation",
  title: "Donate",
  path: "/donation",
  description: "The donation appeal, how to give, and thanks to partners.",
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
        { key: "introEyebrow", label: "Small line above the heading", type: "text" },
        { key: "introHeading", label: "Heading", type: "text" },
        { key: "introText", label: "Text", type: "paragraphs" },
        { key: "introImage", label: "Picture", type: "image" },
        { key: "introImageAlt", label: "Picture description", type: "text" },
      ],
    },
    {
      title: "How donations help",
      fields: [
        { key: "impactEyebrow", label: "Small line above the heading", type: "text" },
        { key: "impactHeading", label: "Heading", type: "text" },
        { key: "impactText", label: "Text", type: "paragraphs" },
        {
          key: "ways",
          label: "Ways to help",
          type: "list",
          itemLabel: "Item",
          itemFields: [
            { key: "icon", label: "Icon (an emoji, e.g. 📚)", type: "text" },
            { key: "title", label: "Title", type: "text" },
            { key: "description", label: "Description", type: "text" },
          ],
        },
      ],
    },
    {
      title: "Appeal and contacts",
      fields: [
        { key: "appealHeading", label: "Heading", type: "text" },
        { key: "appealText", label: "Text", type: "paragraphs" },
        {
          key: "contacts",
          label: "Contact buttons",
          type: "list",
          itemLabel: "Button",
          help: "Type a phone number or email address; visitors can tap it to call or write.",
          itemFields: [
            { key: "label", label: "Label (e.g. Call, Email)", type: "text" },
            { key: "value", label: "Phone number or email", type: "text" },
          ],
        },
      ],
    },
    {
      title: "Partners",
      fields: [
        { key: "partnersEyebrow", label: "Small line above the heading", type: "text" },
        { key: "partnersHeading", label: "Heading", type: "text" },
        {
          key: "partners",
          label: "Partners",
          type: "list",
          itemLabel: "Partner",
          itemFields: [
            { key: "name", label: "Name", type: "text" },
            { key: "text", label: "Text", type: "paragraphs" },
            { key: "linkLabel", label: "Link text (optional)", type: "text" },
            { key: "linkUrl", label: "Link address (optional)", type: "link" },
          ],
        },
      ],
    },
    seoSection,
  ],
  defaults,
};
