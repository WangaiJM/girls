import "./facilities.scss";
import { backgroundUrl, imageSources, splitLines } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { facilitiesPage } from "../../siteContent/pages/facilitiesPage";
import { Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The sections can be changed in the portal (Website Pages → Facilities).
const Facilities = () => {
  const c = usePageContent(facilitiesPage);
  if (!c) return <PageLoading />;

  return (
    <div className="facilities-page">
      <div
        className="facilities-page__banner"
        style={{ backgroundImage: `url("${backgroundUrl(c.bannerImage)}")` }}
        role="img"
        aria-label={c.bannerAlt}
      />

      <div className="container facilities-page__content">
        {c.sections.map(({ title, intro, items, image, imageAlt }, index) => (
          <section
            className={`facility-section${index % 2 === 1 ? " facility-section--image-first" : ""}`}
            key={index}
            aria-labelledby={`facility-${index}`}
          >
            <div className="facility-section__copy">
              <p className="facilities-page__eyebrow">{c.eyebrow}</p>
              <h2 id={`facility-${index}`}>{title}</h2>
              <Paragraphs text={intro} />
              <ul className="facility-section__list">
                {splitLines(items).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
            {image && <img className="facility-section__image" {...imageSources(image, "(max-width: 760px) 100vw, 50vw")} alt={imageAlt} loading="lazy" decoding="async" />}
          </section>
        ))}
      </div>
    </div>
  );
};

export default Facilities;
