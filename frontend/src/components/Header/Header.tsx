import "./Header.scss";
import { Link } from "react-router-dom";
import armsImage from "../../assets/images/arms.png";
import { mediaUrl } from "../../siteContent/contentHelpers";
import { sitePage } from "../../siteContent/pages/sitePage";
import { usePageContent } from "../../siteContent/usePageContent";
import Nav from "../Nav/Nav";

// The logo, school name and motto can be changed in the portal (Website Pages → Header & Footer).
// They stay empty for the moment it takes to load them (the logo keeps its space).
const Header = () => {
  const c = usePageContent(sitePage);

  return (
    <header className="site-header">
      <div className="container">
        <div className="site-header__brand">
          <Link className="site-header__logo" to="/" aria-label={c ? `${c.schoolName} home` : "Home page"}>
            {c && <img src={mediaUrl(c.logo)} alt={`${c.schoolName} logo`} />}
          </Link>
          <div className="site-header__title">
            <h1>
              <Link to="/">{c?.schoolName}</Link>
            </h1>
            <p>{c?.motto}</p>
          </div>
          <img className="site-header__arms" src={armsImage} alt="Coat of arms" />
        </div>
        <Nav />
      </div>
    </header>
  );
};

export default Header;
