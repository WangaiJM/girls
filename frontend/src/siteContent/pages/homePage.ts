import agriParallax from "../../assets/images/site/agri_3.jpg";
import agriImage from "../../assets/images/site/agri_5.jpg";
import classParallax from "../../assets/images/site/class_4.jpg";
import gamesParallax from "../../assets/images/site/games_3.jpg";
import gamesImage from "../../assets/images/site/games_6.jpg";
import girlsImage from "../../assets/images/site/girls1.jpg";
import labSecondImage from "../../assets/images/site/lab_2.jpg";
import labImage from "../../assets/images/site/lab_5.jpg";
import principalImage from "../../assets/images/site/principal.jpg";
import staffImage from "../../assets/images/site/staff_3.jpg";
import { seoSection } from "../seo";
import type { SitePage } from "../siteContentTypes";

const defaults = {
  seoTitle: "Petal Girls Senior School, Naivasha | Girls' Senior School",
  seoDescription:
    "A community-based girls' senior school in Naivasha, Kenya: CBC Grades 10 to 12, day and boarding, with bursaries for girls from families in need.",

  slides: [
    { image: staffImage, alt: "Petal Girls Senior School staff" },
    { image: agriImage, alt: "Students learning through agriculture" },
    { image: labImage, alt: "Students working in the science laboratory" },
    { image: gamesImage, alt: "Students taking part in school games" },
    { image: labSecondImage, alt: "Science learning at Petal Girls Senior School" },
  ],
  collegeLinkLabel: "Visit Petal Ladies VTC",
  collegeLinkUrl: "https://petalladiesvtc.ac.ke/",

  welcomeHeading: "Welcome to Petal Girls Senior School",
  welcomeText: [
    "At Petal Girls Senior School, we are dedicated to providing a nurturing and empowering learning environment for young girls from disadvantaged backgrounds. As a community-based school, we believe that every girl deserves access to quality education, regardless of her circumstances.",
    "With well-equipped facilities and a passionate team of educators, we strive to inspire excellence, build confidence, and unlock the full potential of each student. Our approach blends contemporary teaching methods with strong values to ensure our students thrive academically and develop into confident, capable leaders of tomorrow.",
    "At Petal Girls Senior School, we don’t just educate—we uplift, empower, and transform lives. Welcome to a place where dreams take flight!",
  ].join("\n\n"),
  welcomeImage: girlsImage,
  welcomeImageAlt: "Students at Petal Girls Senior School",

  parallaxOne: agriParallax,
  parallaxTwo: gamesParallax,
  parallaxThree: classParallax,

  donationHeading: "Help Us Empower Every Girl – Your Support Matters!",
  donationIntro: [
    "At Petal Girls Senior School, we believe that every girl deserves a chance to learn, grow, and succeed—regardless of her background. As a community-based school, we are dedicated to providing quality education, mentorship, and a safe learning environment for girls from disadvantaged families.",
    "But we can’t do it alone. Many of our students lack basic learning materials, meals, and essential resources to support their education. With your generosity, we can provide:",
  ].join("\n\n"),
  donationItems: [
    "**Scholarships** for girls who can’t afford school fees",
    "**Textbooks, uniforms, and school supplies**",
    "**Nutritious meals** to keep students focused in class",
    "**Better learning facilities** to enhance education",
  ].join("\n"),
  donationOutro:
    "Every donation, big or small, makes a difference. Together, we can break barriers, uplift communities, and give every girl the opportunity she deserves.",
  donationCallout: "🌱 Donate today and be part of their journey to success! 🌱",
  donationCalloutNote: "For contributions and partnership opportunities",
  donationButtonLabel: "More on Donations",
  donationThanks: "Thank you for making a difference! ❤️",

  principalImage,
  principalImageAlt: "Peter Ngugi, Principal",
  principalCaption: "Principal - Peter Ngugi",
  principalHeading: "Dear Parents, Guardians, and the Esteemed Public",
  principalGreeting: "Greetings from Petal Girls!",
  principalMessage: [
    "At Petal Girls, we are committed to nurturing young minds, fostering excellence, and empowering our students to reach their full potential. Our dedication to academic achievement, character development, and holistic growth remains unwavering.",
    "We take pride in providing a safe, supportive, and inspiring learning environment where every girl is encouraged to dream big, work hard, and achieve greatness. Through a strong partnership with parents and the community, we continue to shape future leaders who will make a positive impact on society.",
    "We welcome your continued support as we strive to uphold our values of integrity, discipline, and excellence. For inquiries, collaborations, or any support, feel free to reach out to us. Together, we can create a brighter future for our students.",
    "Warm regards,",
  ].join("\n\n"),

  numbersHeading: "Petal Girls Senior School in Numbers",
  // `source` names a live count from the school's records (see FIGURE_SOURCES); empty means
  // the typed `value` is shown. The value is also the fallback if the count can't be loaded.
  numbers: [
    { source: "staff", value: "", label: "Staff Members" },
    { source: "students", value: "", label: "Students" },
    { source: "subjects", value: "", label: "Subjects Offered" },
  ],
};

export const FIGURE_SOURCES = [
  { value: "", label: "Typed number (below)" },
  { value: "students", label: "Students: active student records" },
  { value: "staff", label: "Staff: active staff logins" },
  { value: "subjects", label: "Subjects: the subject list" },
  { value: "classes", label: "Classes: this year's streams" },
];

export const homePage: SitePage<typeof defaults> = {
  id: "home",
  title: "Home",
  path: "/",
  description: "The slideshow, welcome text, donation appeal, principal's message and school figures (counted from the school's records, or typed). News and upcoming events come from Announcements and the School Calendar.",
  sections: [
    {
      title: "Slideshow",
      fields: [
        {
          key: "slides",
          label: "Slides",
          type: "list",
          itemLabel: "Slide",
          help: "Wide landscape photos look best. They change every 5 seconds.",
          itemFields: [
            { key: "image", label: "Picture", type: "image" },
            { key: "alt", label: "Description (for screen readers)", type: "text" },
          ],
        },
        { key: "collegeLinkLabel", label: "College button text", type: "text" },
        { key: "collegeLinkUrl", label: "College button link", type: "link" },
      ],
    },
    {
      title: "Welcome",
      fields: [
        { key: "welcomeHeading", label: "Heading", type: "text" },
        { key: "welcomeText", label: "Text", type: "paragraphs" },
        { key: "welcomeImage", label: "Picture", type: "image" },
        { key: "welcomeImageAlt", label: "Picture description", type: "text" },
      ],
    },
    {
      title: "Donation appeal",
      fields: [
        { key: "donationHeading", label: "Heading", type: "text" },
        { key: "donationIntro", label: "Text before the list", type: "paragraphs" },
        { key: "donationItems", label: "What donations provide", type: "lines" },
        { key: "donationOutro", label: "Text after the list", type: "paragraphs" },
        { key: "donationCallout", label: "Call to action", type: "text" },
        { key: "donationCalloutNote", label: "Line above the button", type: "text" },
        { key: "donationButtonLabel", label: "Button text", type: "text", help: "The button opens the Donate page." },
        { key: "donationThanks", label: "Thank-you line", type: "text" },
      ],
    },
    {
      title: "Principal's message",
      fields: [
        { key: "principalImage", label: "Photo", type: "image" },
        { key: "principalImageAlt", label: "Photo description", type: "text" },
        { key: "principalCaption", label: "Caption under the photo", type: "text" },
        { key: "principalHeading", label: "Heading", type: "text" },
        { key: "principalGreeting", label: "Greeting", type: "text" },
        { key: "principalMessage", label: "Message", type: "paragraphs" },
      ],
    },
    {
      title: "School in numbers",
      fields: [
        { key: "numbersHeading", label: "Heading", type: "text" },
        {
          key: "numbers",
          label: "Figures",
          type: "list",
          itemLabel: "Figure",
          help: "Counted figures update by themselves as records change in the portal. A count of zero isn't shown.",
          itemFields: [
            { key: "source", label: "Count from", type: "choice", options: FIGURE_SOURCES },
            {
              key: "value",
              label: "Number",
              type: "text",
              help: "Shown when 'Count from' is Typed number, or if the count can't be loaded. Can be empty.",
            },
            { key: "label", label: "Label", type: "text" },
          ],
        },
      ],
    },
    {
      title: "Background pictures",
      fields: [
        { key: "parallaxOne", label: "Between events and the donation appeal", type: "image" },
        { key: "parallaxTwo", label: "Between the donation appeal and the principal", type: "image" },
        { key: "parallaxThree", label: "Above the school figures", type: "image" },
      ],
    },
    seoSection,
  ],
  defaults,
};
