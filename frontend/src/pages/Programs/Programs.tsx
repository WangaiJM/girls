import "./programs.scss";
import { backgroundUrl, splitLines } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { programmesPage } from "../../siteContent/pages/programmesPage";
import { Inline, Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The text and programme cards can be changed in the portal (Website Pages → Programmes).
const Programs = () => {
  const c = usePageContent(programmesPage);
  if (!c) return <PageLoading />;

  return (
    <div className="programs-page">
      <div
        className="programs-page__banner"
        style={{ backgroundImage: `url("${backgroundUrl(c.bannerImage)}")` }}
        role="img"
        aria-label={c.bannerAlt}
      />

      <div className="container programs-page__content">
        <header className="programs-page__heading">
          <p className="programs-page__eyebrow">{c.eyebrow}</p>
          <h2>{c.heading}</h2>
          <Paragraphs text={c.introText} />
          {c.notice.trim() && (
            <p className="programs-page__transition-notice">
              <strong>
                <Inline text={c.notice} />
              </strong>
            </p>
          )}
          <Paragraphs text={c.moreText} />
        </header>

        <section aria-labelledby="cbc-programs-title">
          <h3 className="programs-page__subheading" id="cbc-programs-title">
            {c.areasHeading}
          </h3>
          <div className="program-area-grid">
            {c.areas.map(({ title, icon, subjects }, i) => (
              <article className="program-area-card" key={i}>
                <span className="program-area-card__icon" aria-hidden="true">
                  {icon}
                </span>
                <h4>{title}</h4>
                <ul>
                  {splitLines(subjects).map((subject, j) => (
                    <li key={j}>{subject}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="programs-page__approach">
          <h3>{c.approachHeading}</h3>
          <Paragraphs text={c.approachText} />
          <p className="programs-page__closing">{c.closing}</p>
        </section>
      </div>
    </div>
  );
};

export default Programs;
