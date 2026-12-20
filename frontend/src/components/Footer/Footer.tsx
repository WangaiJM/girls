import "./footer.scss";
import { contactHref } from "../../siteContent/contentHelpers";
import { sitePage } from "../../siteContent/pages/sitePage";
import { usePageContent } from "../../siteContent/usePageContent";

// The address and phone number can be changed in the portal (Website Pages → Header & Footer).
const Footer = () => {
  const c = usePageContent(sitePage);
  if (!c) return <footer className="site-footer" />;

  return (
    <footer className="site-footer">
      <div className="container site-footer__content">
        <p className="site-footer__rights">
          &copy; {new Date().getFullYear()} {c.schoolName}. All rights reserved.
        </p>
        <address className="site-footer__contact">
          <h2>{c.schoolName}</h2>
          <p>{c.footerAddress}</p>
          <a href={contactHref(c.footerPhone)}>{c.footerPhone}</a>
        </address>
      </div>
    </footer>
  );
};

export default Footer;
