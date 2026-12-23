// Keeps the browser tab title and the search engine tags in step with the page being shown.
// The build writes the same tags into each page's HTML (scripts/prerender.mjs); this updates
// them as visitors move between pages, and uses the latest text admins saved.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { seoHead, type SeoValues } from "../../siteContent/seo";
import { sitePage } from "../../siteContent/pages/sitePage";
import { galleryPage } from "../../siteContent/pages/galleryPage";
import { publicPages } from "../../siteContent/sitePages";
import type { SitePage } from "../../siteContent/siteContentTypes";
import { usePageContent } from "../../siteContent/usePageContent";

// Sets <meta name|property="key" content="..."> in the head, adding it if missing (null removes it).
function setMeta(attribute: "name" | "property", key: string, content: string | null) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (content === null) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.content = content;
}

function setCanonical(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = url;
}

// One public page's tags. Mounted again for each page (key), so its content is that page's.
const PublicPageSeo = ({ page, path, schoolName }: { page: SitePage; path: string; schoolName: string }) => {
  const content = usePageContent(page);

  useEffect(() => {
    if (!content) return;
    const head = seoHead(content as Partial<SeoValues>, path, schoolName);
    document.title = head.title;
    setMeta("name", "description", head.description);
    setCanonical(head.url);
    setMeta("property", "og:title", head.title);
    setMeta("property", "og:description", head.description);
    setMeta("property", "og:url", head.url);
    setMeta("name", "twitter:title", head.title);
    setMeta("name", "twitter:description", head.description);
  }, [content, path, schoolName]);

  return null;
};

const PageSeo = () => {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  const site = usePageContent(sitePage);
  const schoolName = site?.schoolName || sitePage.defaults.schoolName;

  // An album's page uses the Gallery's text, at its own address.
  const page = publicPages.find((p) => p.path === path) ?? (path.startsWith("/gallery/") ? galleryPage : undefined);
  const hidden = ["/login", "/forgot-password", "/reset-password"].includes(path) || path.startsWith("/portal");

  useEffect(() => {
    // The portal and login are private: ask search engines not to list them (robots.txt also blocks them).
    setMeta("name", "robots", hidden ? "noindex, nofollow" : null);
    if (hidden) document.title = `${path === "/login" ? "Log in" : "Portal"} | ${schoolName}`;
    else if (!page) document.title = schoolName;
  }, [hidden, page, path, schoolName]);

  if (!page || hidden) return null;
  return <PublicPageSeo key={page.id} page={page as unknown as SitePage} path={path} schoolName={schoolName} />;
};

export default PageSeo;
