import "./admission.scss";
import { backgroundUrl, imageSources, mediaUrl } from "../../siteContent/contentHelpers";
import PageLoading from "../../siteContent/PageLoading";
import { admissionPage } from "../../siteContent/pages/admissionPage";
import { Paragraphs } from "../../siteContent/RichText";
import { usePageContent } from "../../siteContent/usePageContent";

// The text, fees table and forms can be changed in the portal (Website Pages → Admission).
const Admission = () => {
  const c = usePageContent(admissionPage);
  if (!c) return <PageLoading />;
  const paymentRows = c.paymentRows.filter((row) => row.value);

  return (
    <div className="admission-page">
      <div
        className="admission-page__banner"
        style={{ backgroundImage: `url("${backgroundUrl(c.bannerImage)}")` }}
        role="img"
        aria-label={c.bannerAlt}
      />

      <div className="container admission-page__content">
        <section className="admission-overview" aria-labelledby="admission-title">
          <div className="admission-overview__copy">
            <p className="admission-section__eyebrow">{c.eyebrow}</p>
            <h2 id="admission-title">{c.heading}</h2>
            <h3>{c.feesHeading}</h3>

            <div className="admission-table-wrapper" role="region" aria-label={c.feesHeading} tabIndex={0}>
              <table className="admission-fees">
                <caption>{c.feesCaption}</caption>
                <thead>
                  <tr>
                    <th scope="col">Fee category</th>
                    <th scope="col">Term 1</th>
                    <th scope="col">Term 2</th>
                    <th scope="col">Term 3</th>
                    <th scope="col">Total (Ksh)</th>
                  </tr>
                </thead>
                <tbody>
                  {c.feeRows.map(({ label, term1, term2, term3, total }, i) => (
                    <tr key={i}>
                      <th scope="row">{label}</th>
                      <td>{term1 || "—"}</td>
                      <td>{term2 || "—"}</td>
                      <td>{term3 || "—"}</td>
                      <td>{total || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {paymentRows.length > 0 && (
              <aside className="admission-payment" aria-labelledby="admission-payment-title">
                <h3 id="admission-payment-title">{c.paymentHeading}</h3>
                <dl>
                  {paymentRows.map(({ label, value }, i) => (
                    <div key={i}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <Paragraphs text={c.paymentNote} />
              </aside>
            )}

            <Paragraphs text={c.feesText} />
          </div>
          <img className="admission-overview__image" {...imageSources(c.image, "(max-width: 760px) 100vw, 50vw")} alt={c.imageAlt} loading="lazy" decoding="async" />
        </section>

        <section className="admission-downloads" aria-label="Admission documents">
          {c.downloads
            .filter((form) => form.file)
            .map(({ description, label, file }, i) => (
              <article className="admission-download" key={i}>
                <p>{description}</p>
                <a className="admission-download__button" href={mediaUrl(file)} download>
                  {label}
                </a>
              </article>
            ))}
        </section>
      </div>
    </div>
  );
};

export default Admission;
