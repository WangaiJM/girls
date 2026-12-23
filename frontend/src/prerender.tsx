// Build-time only (not part of the website's code): scripts/prerender.mjs builds this file for
// Node and calls renderPage() for each public page, so every page's HTML file already holds its
// text for search engines and AI crawlers that don't run JavaScript. The browser then draws the
// page again as usual (main.tsx).
/* eslint-disable react-refresh/only-export-components -- a build entry, not a component module */
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { Layout } from "./App";
import AuthProvider from "./auth/AuthProvider";
import { mergeContent } from "./siteContent/contentHelpers";
import { contactPage } from "./siteContent/pages/contactPage";
import { sitePage } from "./siteContent/pages/sitePage";
import { LOGO_IMAGE, SITE_URL, seoHead } from "./siteContent/seo";
import { publicPages } from "./siteContent/sitePages";
import { preloadPages } from "./siteContent/usePageContent";

export { contactPage, mergeContent, publicPages, seoHead, sitePage, LOGO_IMAGE, SITE_URL };

// `saved` = each page's saved changes by page id (from the live server, or {} for the original text).
export function renderPage(path: string, saved: Record<string, Record<string, unknown>>) {
  preloadPages(saved);
  return renderToString(
    <StrictMode>
      <StaticRouter location={path}>
        <AuthProvider>
          <Layout />
        </AuthProvider>
      </StaticRouter>
    </StrictMode>,
  );
}
