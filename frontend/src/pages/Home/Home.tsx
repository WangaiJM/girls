import "./home.scss";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import Carousel from "../../components/Carousel/Carousel";
import EventsSection from "../../components/EventsSection/EventsSection";
import NewsSection from "../../components/NewsSection/NewsSection";
import { mediaUrl, schoolFigures, splitLines } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { homePage } from "../../siteContent/pages/homePage";
import { Inline, Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The text and pictures can be changed in the portal (Website Pages → Home).

// The same light blue tint as before, over the chosen picture.
const parallaxStyle = (image: string) => ({
  backgroundImage: `linear-gradient(rgb(26 35 126 / 15%), rgb(26 35 126 / 15%)), url("${mediaUrl(image)}")`,
});

const Home = () => {
  const c = usePageContent(homePage);
  // Live counts for "School in Numbers" (students, staff, …), counted by the backend.
  const [counts, setCounts] = useState<Record<string, number> | null | "failed">(null);

  useEffect(() => {
    api<Record<string, number>>("/site/numbers")
      .then(setCounts)
      .catch(() => setCounts("failed"));
  }, []);

  if (!c) return <PageLoading />;
  const figures = schoolFigures(c.numbers, counts);

  return (
    <>
      <Carousel slides={c.slides} linkLabel={c.collegeLinkLabel} linkUrl={c.collegeLinkUrl} />
      <div className="container home-page">
        <section className="welcome-section" aria-labelledby="welcome-heading">
          <div className="welcome-section__content">
            <h2 id="welcome-heading">{c.welcomeHeading}</h2>
            <Paragraphs text={c.welcomeText} />
          </div>
          <img className="welcome-section__image" src={mediaUrl(c.welcomeImage)} alt={c.welcomeImageAlt} />
        </section>

        <NewsSection />
        <EventsSection />

        <div className="parallax" style={parallaxStyle(c.parallaxOne)} role="presentation" />

        <section className="donation-section" aria-labelledby="donation-heading">
          <h2 id="donation-heading">{c.donationHeading}</h2>
          <Paragraphs text={c.donationIntro} />
          <ul className="donation-section__list">
            {splitLines(c.donationItems).map((item, itemIndex) => (
              <li key={itemIndex}>
                ✅ <Inline text={item} />
              </li>
            ))}
          </ul>
          <Paragraphs text={c.donationOutro} />
          <div className="donation-section__callout">
            <p>{c.donationCallout}</p>
            <p>{c.donationCalloutNote}</p>
            <Link className="button" to="/donation">
              {c.donationButtonLabel}
            </Link>
            <p>{c.donationThanks}</p>
          </div>
        </section>

        <div className="parallax" style={parallaxStyle(c.parallaxTwo)} role="presentation" />

        <section className="principal-section" aria-labelledby="principal-heading">
          <div className="principal-section__portrait">
            <img src={mediaUrl(c.principalImage)} alt={c.principalImageAlt} />
            <p className="center">{c.principalCaption}</p>
          </div>
          <div className="principal-section__message">
            <h2 id="principal-heading">{c.principalHeading}</h2>
            <h3>{c.principalGreeting}</h3>
            <Paragraphs text={c.principalMessage} />
          </div>
        </section>

        <div className="parallax" style={parallaxStyle(c.parallaxThree)} role="presentation" />

        {figures.length > 0 && (
          <section className="school-numbers" aria-labelledby="school-numbers-heading">
            <h2 id="school-numbers-heading">{c.numbersHeading}</h2>
            <div className="school-numbers__grid">
              {figures.map(({ value, label }, i) => (
                <article className="school-numbers__card" key={i}>
                  <p className="school-numbers__value">{value}</p>
                  <p>{label}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
};

export default Home;
