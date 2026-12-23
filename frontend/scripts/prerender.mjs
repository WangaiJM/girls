// Runs after "vite build" (npm run build): writes each public page as its own HTML file, with
// its search title, description, social preview tags, the school's details for Google, and the
// page's text already in it. Most AI crawlers (and link previews) don't run JavaScript, so
// without this they would only see an empty page. Also writes app.html (the plain app, for the
// portal, login and album pages), sitemap.xml and llms.txt. public/.htaccess sends /about to
// about.html, and other addresses to app.html.
//
// The text is the pages' original text, unless PRERENDER_API_URL points at the live server's
// API (e.g. https://api.example.ac.ke/api): then admins' saved edits and published albums are
// used. Never point it at a development database, or test edits end up on the live site.
//
//   node scripts/prerender.mjs [--outDir dist]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outIndex = process.argv.indexOf("--outDir");
const outDir = path.resolve(root, outIndex > 0 ? process.argv[outIndex + 1] : "dist");
const ssrDir = path.join(root, "node_modules", ".prerender");
const apiUrl = (process.env.PRERENDER_API_URL || "").replace(/\/+$/, "");

// 1. Build src/prerender.tsx for Node. Pictures get the same file names as in the website build.
await build({
  root,
  logLevel: "warn",
  build: { ssr: "src/prerender.tsx", outDir: ssrDir, emptyOutDir: true, copyPublicDir: false },
});
const site = await import(pathToFileURL(path.join(ssrDir, "prerender.js")).href);

// 2. The saved edits, from the live server if one is given.
async function getJson(urlPath) {
  try {
    const res = await fetch(apiUrl + urlPath, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`prerender: could not load ${apiUrl}${urlPath} (${err.message}); using the original text.`);
    return null;
  }
}

const pageIds = [...site.publicPages.map((page) => page.id), site.sitePage.id];
const saved = {};
for (const id of pageIds) saved[id] = apiUrl ? ((await getJson(`/site/pages/${id}`))?.content ?? {}) : {};
const albums = apiUrl ? ((await getJson("/gallery/albums"))?.albums ?? []) : [];
console.log(apiUrl ? `prerender: text from ${apiUrl}` : "prerender: original page text (PRERENDER_API_URL not set)");

// 3. The website build's index.html is the template. If this script already ran on this
//    folder, index.html is the Home page now, so start again from app.html.
const indexFile = path.join(outDir, "index.html");
const appFile = path.join(outDir, "app.html");
let template = fs.readFileSync(indexFile, "utf8");
if (!template.includes('<div id="root"></div>')) template = fs.readFileSync(appFile, "utf8");
fs.writeFileSync(appFile, template);

const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// JSON inside a <script> tag: "<" escaped so text can't close the tag.
const scriptJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

const siteValues = site.mergeContent(site.sitePage.defaults, saved.site);
const contact = site.mergeContent(site.contactPage.defaults, saved.contact);
const home = site.mergeContent(site.publicPages[0].defaults, saved.home);
const SITE_URL = site.SITE_URL;

// The school's details for Google (schema.org), the same on every page.
const details = contact.details ?? [];
const phones = details.map((d) => d.value).filter((v) => /^\+?[\d\s()-]{7,}$/.test(v));
const emails = details.map((d) => d.value).filter((v) => /^[^\s@]+@[^\s@]+$/.test(v));
const map = /!2d(-?[\d.]+)!3d(-?[\d.]+)/.exec(contact.mapUrl ?? "");
const school = {
  "@context": "https://schema.org",
  "@type": "HighSchool",
  "@id": `${SITE_URL}/#school`,
  name: siteValues.schoolName,
  alternateName: "PGSS",
  slogan: siteValues.motto,
  description: home.seoDescription,
  url: `${SITE_URL}/`,
  logo: SITE_URL + site.LOGO_IMAGE,
  image: `${SITE_URL}/og-image.jpg`,
  ...(phones.length && { telephone: phones[0] }),
  ...(emails.length && { email: emails[0] }),
  address: {
    "@type": "PostalAddress",
    streetAddress: siteValues.footerAddress,
    addressLocality: "Naivasha",
    addressRegion: "Nakuru County",
    addressCountry: "KE",
  },
  ...(map && { geo: { "@type": "GeoCoordinates", latitude: Number(map[2]), longitude: Number(map[1]) } }),
};

function pageHtml(page, values) {
  const head = site.seoHead(values, page.path, siteValues.schoolName);
  const tags = [
    `<link rel="canonical" href="${escapeHtml(head.url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(siteValues.schoolName)}" />`,
    `<meta property="og:locale" content="en_KE" />`,
    `<meta property="og:title" content="${escapeHtml(head.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(head.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(head.url)}" />`,
    `<meta property="og:image" content="${escapeHtml(head.image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(head.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(head.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(head.image)}" />`,
    `<script type="application/ld+json">${scriptJson(school)}</script>`,
    // The content this page was built with, so the browser shows it at once (usePageContent).
    `<script>window.__PAGES__=${scriptJson({ [site.sitePage.id]: saved.site, [page.id]: saved[page.id] })}</script>`,
  ];
  return template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(head.title)}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${escapeHtml(head.description)}" />`)
    .replace("</head>", `    ${tags.join("\n    ")}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${site.renderPage(page.path, saved)}</div>`);
}

// 4. One file per public page: / → index.html, /about → about.html.
const written = [];
for (const page of site.publicPages) {
  const values = site.mergeContent(page.defaults, saved[page.id]);
  const file = page.path === "/" ? "index.html" : `${page.path.slice(1)}.html`;
  fs.writeFileSync(path.join(outDir, file), pageHtml(page, values));
  written.push({ page, values });
}

// 5. sitemap.xml: the public pages and published albums.
const today = new Date().toISOString().slice(0, 10);
const urls = [
  ...written.map(({ page }) => `${SITE_URL}${page.path}`),
  ...albums.map((album) => `${SITE_URL}/gallery/${album.id}`),
];
fs.writeFileSync(
  path.join(outDir, "sitemap.xml"),
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc><lastmod>${today}</lastmod></url>`),
    "</urlset>",
    "",
  ].join("\n"),
);

// 6. llms.txt: a short plain-text guide to the site for AI assistants (llmstxt.org).
fs.writeFileSync(
  path.join(outDir, "llms.txt"),
  [
    `# ${siteValues.schoolName}`,
    "",
    `> ${home.seoDescription}`,
    "",
    `Motto: "${siteValues.motto}". Location: Naivasha, Nakuru County, Kenya.`,
    "",
    "## Pages",
    "",
    ...written.map(({ page, values }) => `- [${page.title}](${SITE_URL}${page.path}): ${values.seoDescription}`),
    "",
    "## Contact",
    "",
    ...details.filter((d) => d.label && d.value).map((d) => `- ${d.label}: ${d.value}`),
    "",
    "## Private",
    "",
    `- ${SITE_URL}/portal and ${SITE_URL}/login are the school's private portal for staff, students and parents.`,
    "",
  ].join("\n"),
);

for (const file of ["og-image.jpg", "logo.png"]) {
  if (!fs.existsSync(path.join(outDir, file))) console.warn(`prerender: ${file} is missing; run "npm run images:shrink" in backend/.`);
}
fs.rmSync(ssrDir, { recursive: true, force: true });
console.log(`prerender: wrote ${written.length} pages, app.html, sitemap.xml (${urls.length} addresses) and llms.txt`);
