// Every editable website page, in the order the portal lists them.
// The Gallery isn't editable yet; it still lives in the code.
import { aboutPage } from "./pages/aboutPage";
import { admissionPage } from "./pages/admissionPage";
import { contactPage } from "./pages/contactPage";
import { donationPage } from "./pages/donationPage";
import { facilitiesPage } from "./pages/facilitiesPage";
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
  donationPage,
  contactPage,
  sitePage,
] as unknown as SitePage[];
