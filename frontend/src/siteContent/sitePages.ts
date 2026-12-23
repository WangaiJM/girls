// Every editable website page, in the order the portal lists them.
// The Gallery's albums and photos have their own pages (Website → Gallery); only its heading is here.
import { aboutPage } from "./pages/aboutPage";
import { admissionPage } from "./pages/admissionPage";
import { contactPage } from "./pages/contactPage";
import { donationPage } from "./pages/donationPage";
import { facilitiesPage } from "./pages/facilitiesPage";
import { galleryPage } from "./pages/galleryPage";
import { homePage } from "./pages/homePage";
import { programmesPage } from "./pages/programmesPage";
import { sitePage } from "./pages/sitePage";
import type { SitePage } from "./siteContentTypes";

export const sitePages = [
  homePage,
  aboutPage,
  admissionPage,
  programmesPage,
  facilitiesPage,
  galleryPage,
  donationPage,
  contactPage,
  sitePage,
] as unknown as SitePage[];

// The pages visitors see, each with its own address (everything except the header and footer).
export const publicPages = sitePages.filter((page) => page.id !== "site");
