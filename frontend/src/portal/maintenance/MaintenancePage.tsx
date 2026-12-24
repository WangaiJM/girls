// The page everyone but the super admin sees while the portal is closed for maintenance.
// `children` lets the login page add the super admin's own login below it.
import "../portal.scss";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { contactHref, mediaUrl } from "../../siteContent/contentHelpers";
import { sitePage } from "../../siteContent/pages/sitePage";
import { usePageContent } from "../../siteContent/usePageContent";
import { formatUntil, type MaintenanceStatus } from "./maintenanceOptions";

type Props = { status: MaintenanceStatus; children?: ReactNode };

const MaintenancePage = ({ status, children }: Props) => {
  const site = usePageContent(sitePage); // logo and phone number, as on the website
  const until = formatUntil(status.until);

  return (
    <div className="maintenance-page">
      <div className="maintenance-card" role="status">
        {site && <img className="maintenance-card__logo" src={mediaUrl(site.logo)} alt="" />}
        <p className="maintenance-card__school">Petal Girls Senior School · School Portal</p>
        <span className="maintenance-card__icon" aria-hidden="true">🛠</span>
        <h1>We'll be back soon</h1>
        <p className="maintenance-card__lead">The school portal is closed for maintenance.</p>
        {until && (
          <p className="maintenance-card__until">
            Expected back: <strong>{until}</strong>
          </p>
        )}
        <p className="maintenance-card__message">{status.message}</p>
        <div className="maintenance-card__actions">
          <button type="button" className="portal-button" onClick={() => window.location.reload()}>
            Try again
          </button>
          <Link to="/" className="portal-button portal-button--light">
            Go to the school website
          </Link>
        </div>
        {site?.footerPhone && (
          <p className="portal-muted maintenance-card__contact">
            Something urgent? Call the school office on{" "}
            <a href={contactHref(site.footerPhone)}>{site.footerPhone}</a>.
          </p>
        )}
        {children}
      </div>
    </div>
  );
};

export default MaintenancePage;
