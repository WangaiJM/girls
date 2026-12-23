import "./donation.scss";
import { backgroundUrl, contactHref, imageSources, isEmail, safeHref } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { donationPage } from "../../siteContent/pages/donationPage";
import { Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The text, contacts and partners can be changed in the portal (Website Pages → Donate).
const Donation = () => {
  const c = usePageContent(donationPage);
  if (!c) return <PageLoading />;

  return (
    <div className="donation-page">
      <div
        className="donation-page__banner"
        style={{ backgroundImage: `url("${backgroundUrl(c.bannerImage)}")` }}
        role="img"
        aria-label={c.bannerAlt}
      />

      <div className="container donation-page__content">
        <section className="donation-intro" aria-labelledby="donation-title">
          <div className="donation-intro__copy">
            <p className="donation-page__eyebrow">{c.introEyebrow}</p>
            <h2 id="donation-title">{c.introHeading}</h2>
            <Paragraphs text={c.introText} />
          </div>
          <img className="donation-intro__image" {...imageSources(c.introImage, "(max-width: 760px) 100vw, 50vw")} alt={c.introImageAlt} loading="lazy" decoding="async" />
        </section>

        <section className="donation-impact" aria-labelledby="donation-impact-title">
          <div className="donation-impact__heading">
            <p className="donation-page__eyebrow">{c.impactEyebrow}</p>
            <h2 id="donation-impact-title">{c.impactHeading}</h2>
            <Paragraphs text={c.impactText} />
          </div>

          <ul className="donation-impact__list">
            {c.ways.map(({ icon, title, description }, i) => (
              <li className="donation-impact__item" key={i}>
                <span className="donation-impact__icon" aria-hidden="true">
                  {icon}
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="donation-appeal" aria-labelledby="donation-appeal-title">
          <h2 id="donation-appeal-title">{c.appealHeading}</h2>
          <Paragraphs text={c.appealText} />
          <div className="donation-appeal__contacts">
            {c.contacts.map(({ label, value }, i) => (
              <a
                key={i}
                className={`donation-appeal__contact${isEmail(value) ? " donation-appeal__contact--email" : ""}`}
                href={contactHref(value)}
              >
                {label ? `${label}: ${value}` : value}
              </a>
            ))}
          </div>
        </section>

        <section className="donation-partners" aria-labelledby="donation-partners-title">
          <header className="donation-partners__heading">
            <p className="donation-page__eyebrow">{c.partnersEyebrow}</p>
            <h2 id="donation-partners-title">{c.partnersHeading}</h2>
          </header>
          <div className="donation-partners__list">
            {c.partners.map(({ name, text, linkLabel, linkUrl }, i) => (
              <article className="donation-partner" key={i}>
                <h3>{name}</h3>
                <Paragraphs text={text} />
                {safeHref(linkUrl) && (
                  <a href={safeHref(linkUrl)} target="_blank" rel="noreferrer">
                    {linkLabel || linkUrl}
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Donation;
