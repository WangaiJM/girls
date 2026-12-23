import "./about.scss";
import { backgroundUrl, imageSources } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { aboutPage } from "../../siteContent/pages/aboutPage";
import { Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The text and pictures can be changed in the portal (Website Pages → About Us).
const About = () => {
  const c = usePageContent(aboutPage);
  if (!c) return <PageLoading />;

  return (
    <div className="about-page">
      <section
        className="about-page__banner"
        style={{ backgroundImage: `url("${backgroundUrl(c.bannerImage)}")` }}
        role="img"
        aria-label={c.bannerAlt}
      />

      <div className="container about-page__content">
        <section className="about-section about-section--intro">
          <div className="about-section__copy">
            <h2>{c.introHeading}</h2>
            <Paragraphs text={c.introText} />
          </div>
          <img className="about-section__image" {...imageSources(c.introImage, "(max-width: 760px) 100vw, 50vw")} alt={c.introImageAlt} loading="lazy" decoding="async" />
        </section>

        <section className="about-section about-section--mission">
          <div className="about-section__copy">
            <h2>{c.missionHeading}</h2>
            <Paragraphs text={c.missionText} />
            <h2>{c.visionHeading}</h2>
            <Paragraphs text={c.visionText} />
            <h2>{c.objectivesHeading}</h2>
            <Paragraphs text={c.objectivesText} />
          </div>
          <img className="about-section__image" {...imageSources(c.missionImage, "(max-width: 760px) 100vw, 50vw")} alt={c.missionImageAlt} loading="lazy" decoding="async" />
        </section>

        <section className="about-section about-section--bursary">
          <div className="about-section__copy">
            <h2>{c.bursaryHeading}</h2>
            <Paragraphs text={c.bursaryText} />
          </div>
        </section>

        <section className="about-section about-section--parents">
          <div className="about-section__copy">
            <h2>{c.parentsHeading}</h2>
            <img
              className="about-section__image about-section__image--inline"
              {...imageSources(c.parentsImage, "(max-width: 760px) 100vw, 50vw")}
              alt={c.parentsImageAlt}
              loading="lazy"
              decoding="async"
            />
            <Paragraphs text={c.parentsIntro} />
            {c.parentTopics.map(({ title, text }, i) => (
              <div className="about-section__parent-topic" key={i}>
                <h3>{title}</h3>
                <Paragraphs text={text} />
              </div>
            ))}
            <Paragraphs text={c.parentsClosing} />
          </div>
        </section>
      </div>
    </div>
  );
};

export default About;
